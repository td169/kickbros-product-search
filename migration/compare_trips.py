#!/usr/bin/env python3
"""
Compare the old Excel trips ("Personal Shopping.xlsx") with what Supabase has now, and restore
only the items you pick into trip_items. Reads the Excel file with import_trips.py's own rules.

Read-only unless you pass --restore. Never prints your keys.

    pip install openpyxl

    # 1. Report (read-only). Saves a numbered list to ~/.kickbros-restore/plan.json
    SUPABASE_URL=https://xxxxx.supabase.co SUPABASE_ANON_KEY=eyJ... \\
        python3 migration/compare_trips.py "/path/to/Personal Shopping.xlsx"

    # 2. Restore the numbers you approve from that list (asks "yes" before writing anything)
    SUPABASE_URL=... SUPABASE_ANON_KEY=... \\
        python3 migration/compare_trips.py "/path/to/Personal Shopping.xlsx" --restore 3,7,12

    --restore all-missing   every item that's in Excel but on no trip in Supabase
    --excel-only            just the Excel side (counts and totals), no keys needed

Restoring needs the trip_items table (migration/trip_items.sql). A restored item is a new
trip_items row with the Excel figures (linked to its catalog product when one with the same name
exists); a "differs" item gets the Excel figures written over that trip's own copy.
"""

import datetime
import difflib
import json
import os
import re
import sys
import unicodedata
import urllib.error
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import import_trips  # noqa: E402  (same folder: the Excel parsing rules)

PLAN_DIR = os.path.expanduser('~/.kickbros-restore')
PLAN_FILE = os.path.join(PLAN_DIR, 'plan.json')
APP_LIMIT = 300  # how many products the app used to load (the newest only)

# Excel column -> (trip_items column, products column)
FIELDS = [
    ('eu_retail', 'fr_price', 'eu_retail', 'FR price'),
    ('uk_retail', 'uk_price', 'uk_retail', 'UK price'),
    ('sale_price', 'sale_price', 'sale_price', 'sale price'),
    ('quantity', 'quantity', 'quantity', 'quantity'),
    ('total_profit', 'total_profit', 'total_profit', 'total profit'),
]


def norm(name):
    s = unicodedata.normalize('NFKD', str(name or '')).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]+', ' ', s).strip()


def money(v):
    return '—' if v is None else f'{v:,.2f}'


class MissingTable(Exception):
    pass


class Supa:
    def __init__(self, url, key):
        self.base = url.rstrip('/') + '/rest/v1/'
        self.headers = {'apikey': key, 'Content-Type': 'application/json'}
        # A legacy anon key is a JWT and goes in Authorization too; a new sb_publishable_ key
        # is only accepted in apikey.
        if key.startswith('eyJ'):
            self.headers['Authorization'] = 'Bearer ' + key

    def request(self, method, path, body=None, prefer=None):
        headers = dict(self.headers)
        if prefer:
            headers['Prefer'] = prefer
        data = json.dumps(body).encode() if body is not None else None
        req = urllib.request.Request(self.base + path, data=data, method=method, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=60) as res:
                text = res.read().decode()
                return json.loads(text) if text else None
        except urllib.error.HTTPError as e:
            said = e.read().decode(errors='replace')
            if e.code == 404 and ('PGRST205' in said or '42P01' in said):
                raise MissingTable(path.split('?')[0])
            raise RuntimeError(f'{method} {path.split("?")[0]}: HTTP {e.code} {said[:300]}')

    def all_rows(self, table, select='*', order='id'):
        rows = []
        offset = 0
        while True:
            page = self.request('GET', f'{table}?select={select}&order={order}&offset={offset}&limit=1000')
            rows.extend(page or [])
            if not page or len(page) < 1000:
                return rows
            offset += 1000

    def insert(self, table, row):
        return self.request('POST', table, row, prefer='return=representation')

    def update(self, table, row_id, patch):
        return self.request('PATCH', f'{table}?id=eq.{urllib.parse.quote(str(row_id))}', patch, prefer='return=representation')


def read_excel(path):
    import openpyxl
    wb = openpyxl.load_workbook(path, data_only=True)
    trips = {}
    for sheet in import_trips.TRIP_SHEETS:
        if sheet not in wb.sheetnames:
            print(f'!! Sheet not found, skipping: {sheet}')
            continue
        rows, _ = import_trips.parse_sheet(wb[sheet], sheet)
        trips[sheet] = rows
    return trips


def totals(rows, get):
    sold = [r for r in rows if get(r, 'status') == 'sold']
    rev = sum((get(r, 'sale_price') or 0) * (get(r, 'quantity') or 1) for r in sold)
    prof = 0
    for r in sold:
        tp = get(r, 'total_profit')
        prof += tp if tp is not None else (get(r, 'profit') or 0) * (get(r, 'quantity') or 1)
    return len(rows), len(sold), rev, prof


def excel_get(r, k):
    return r.get(k)


def print_excel(trips):
    print('Excel trips (Personal Shopping.xlsx):')
    for trip, rows in trips.items():
        n, sold, rev, prof = totals(rows, excel_get)
        print(f'  {trip:34s} {n:3d} items, {sold:3d} sold, revenue £{money(rev)}, profit £{money(prof)}')


def match_rows(excel_rows, db_rows, db_name, same_figures):
    """One-to-one. A trip can hold the same name several times (four "Goyard Toiletry Bag" on one
    trip), so: same name and same figures first, then same name with the closest figures, then a
    close name (85%+). Returns [(excel, db or None)] in Excel order, and the db rows left over."""
    left = list(db_rows)
    found = {}
    for idx, er in enumerate(excel_rows):
        n = norm(er['product_name'])
        hit = next((d for d in left if norm(db_name(d)) == n and same_figures(er, d) == 0), None)
        if hit:
            left.remove(hit)
            found[idx] = hit
    # Every figure the same under another name: the item was renamed in the app (LV's "M44875"
    # became "Pochette Métis Monogram" once checked), not lost.
    for idx, er in enumerate(excel_rows):
        if idx in found:
            continue
        hit = next((d for d in left if same_figures(er, d) == 0), None)
        if hit:
            left.remove(hit)
            found[idx] = hit
    for idx, er in enumerate(excel_rows):
        if idx in found:
            continue
        n = norm(er['product_name'])
        same = [d for d in left if norm(db_name(d)) == n]
        if same:
            hit = min(same, key=lambda d: same_figures(er, d))
            left.remove(hit)
            found[idx] = hit
    for idx, er in enumerate(excel_rows):
        if idx in found:
            continue
        n = norm(er['product_name'])
        best, score = None, 0
        for d in left:
            sc = difflib.SequenceMatcher(None, n, norm(db_name(d))).ratio()
            if sc > score:
                best, score = d, sc
        if best and score >= 0.85:
            left.remove(best)
            found[idx] = best
    return [(er, found.get(idx)) for idx, er in enumerate(excel_rows)], left


def close(a, b):
    return a is not None and b is not None and abs(float(a) - float(b)) < 0.01


def main():
    args = sys.argv[1:]
    if not args or args[0].startswith('-'):
        print(__doc__)
        sys.exit(1)
    xlsx = os.path.expanduser(args[0])
    restore = None
    if '--restore' in args:
        i = args.index('--restore')
        restore = args[i + 1] if i + 1 < len(args) else ''
    trips = read_excel(xlsx)
    print_excel(trips)
    if '--excel-only' in args:
        return

    url = os.environ.get('SUPABASE_URL')
    key = os.environ.get('SUPABASE_ANON_KEY')
    if not url or not key:
        print('\nSet SUPABASE_URL and SUPABASE_ANON_KEY to compare with Supabase (or pass --excel-only).')
        sys.exit(1)
    supa = Supa(url, key)

    if restore is not None:
        return do_restore(supa, restore, '--yes' in args)

    products = supa.all_rows('products', 'id,created_at,brand,product_name,trip_label,eu_retail,uk_retail,sale_price,profit,total_profit,quantity,status')
    try:
        items = supa.all_rows('trip_items')
        have_items = True
    except MissingTable:
        items, have_items = [], False
    by_id = {p['id']: p for p in products}
    # The app's order: newest first, ties by id ascending.
    ranked = sorted(products, key=lambda p: p.get('id') or '')
    ranked = sorted(ranked, key=lambda p: p.get('created_at') or '', reverse=True)
    rank = {p['id']: i + 1 for i, p in enumerate(ranked)}

    print(f'\nSupabase: {len(products)} products', end='')
    if len(products) > APP_LIMIT:
        print(f' (the app only ever loaded the newest {APP_LIMIT}, so {len(products) - APP_LIMIT} never showed anywhere in it)', end='')
    print('.')
    print('trip_items: ' + (f'{len(items)} rows.' if have_items else 'not set up yet (run migration/trip_items.sql), so trips are read from products.trip_label.'))

    def db_rows_for(trip):
        if have_items:
            return [i for i in items if i.get('trip_label') == trip]
        return [p for p in products if p.get('trip_label') == trip]

    def db_name(d):
        if have_items:
            p = by_id.get(d.get('product_id'))
            return (p and p.get('product_name')) or d.get('product_name')
        return d.get('product_name')

    def db_val(d, excel_col):
        col = next(f for f in FIELDS if f[0] == excel_col)
        return d.get(col[1] if have_items else col[2])

    plan = []
    for trip, excel_rows in trips.items():
        db_rows = db_rows_for(trip)
        n, sold, rev, prof = totals(db_rows, lambda r, k: db_val(r, k) if k in [f[0] for f in FIELDS] else r.get(k))
        en, esold, erev, eprof = totals(excel_rows, excel_get)
        print(f'\n=== {trip} ===')
        print(f'  Excel:    {en:3d} items, revenue £{money(erev)}, profit £{money(eprof)}')
        print(f'  Supabase: {n:3d} items, revenue £{money(rev)}, profit £{money(prof)}')
        def differing(er, d):
            return sum(1 for ecol, _, _, _ in FIELDS if er.get(ecol) is not None and not close(er.get(ecol), db_val(d, ecol)))
        pairs, extra = match_rows(excel_rows, db_rows, db_name, differing)
        on_this_trip = {(d.get('product_id') if have_items else d.get('id')) for d in db_rows}
        for er, d in pairs:
            if d is None:
                # Is it somewhere else? (Not one of this trip's own items with the same name.)
                elsewhere = [p for p in products if norm(p.get('product_name')) == norm(er['product_name']) and p['id'] not in on_this_trip]
                where = []
                for p in elsewhere:
                    on = [i['trip_label'] for i in items if i.get('product_id') == p['id']] if have_items else ([p['trip_label']] if p.get('trip_label') else [])
                    where.append(('on ' + ', '.join(on)) if on else 'on no trip')
                note = ('in the catalog ' + '; '.join(where)) if elsewhere else 'not in the catalog at all'
                plan.append({'n': len(plan) + 1, 'kind': 'missing', 'trip': trip, 'excel': er,
                             'catalog_product_id': elsewhere[0]['id'] if elsewhere else None, 'note': note})
                p = plan[-1]
                print(f'  [{p["n"]}] MISSING  {er["product_name"]}  (Excel: FR €{money(er["eu_retail"])}, UK £{money(er["uk_retail"])}, '
                      f'sale £{money(er["sale_price"])}, qty {er["quantity"]})  {note}')
                continue
            diffs = []
            for ecol, _, _, label in FIELDS:
                ev, dv = er.get(ecol), db_val(d, ecol)
                if ev is None:
                    continue
                if dv is None or not close(ev, dv):
                    diffs.append((ecol, label, ev, dv))
            st = d.get('status')
            if er['status'] in ('sold', 'stock') and st != er['status']:
                diffs.append(('status', 'status', er['status'], st))
            pid = d.get('product_id') if have_items else d.get('id')
            hidden = pid in rank and rank[pid] > APP_LIMIT
            tail = '  (was hidden in the app: older than the newest 300, not lost)' if hidden else ''
            if diffs:
                plan.append({'n': len(plan) + 1, 'kind': 'differs', 'trip': trip, 'excel': er,
                             'row_id': d.get('id'), 'table': 'trip_items' if have_items else 'products',
                             'diffs': [[c, lab, ev, dv] for c, lab, ev, dv in diffs]})
                p = plan[-1]
                txt = '; '.join(f'{lab} Excel {money(ev) if not isinstance(ev, str) else ev} vs now {money(dv) if not isinstance(dv, str) and dv is not None else dv}'
                                for _, lab, ev, dv in diffs)
                print(f'  [{p["n"]}] DIFFERS  {er["product_name"]}: {txt}{tail}')
            elif hidden:
                print(f'       ok       {er["product_name"]}{tail}')
        for d in extra:
            print(f'       only in Supabase: {db_name(d)} (added in the app, not in Excel)')

    os.makedirs(PLAN_DIR, exist_ok=True)
    with open(PLAN_FILE, 'w') as f:
        json.dump({'made_at': datetime.datetime.now().isoformat(), 'xlsx': xlsx, 'have_trip_items': have_items, 'plan': plan}, f, indent=1, default=str)
    missing = sum(1 for p in plan if p['kind'] == 'missing')
    differs = len(plan) - missing
    print(f'\n{missing} missing, {differs} with different figures. Saved the list to {PLAN_FILE}')
    if plan:
        print('Nothing has been changed. To restore some: --restore 1,4,7 (or --restore all-missing).')


def do_restore(supa, which, yes):
    if not os.path.exists(PLAN_FILE):
        print('Run the report first (without --restore).')
        sys.exit(1)
    plan = json.load(open(PLAN_FILE))['plan']
    try:
        supa.request('GET', 'trip_items?select=id&limit=1')
    except MissingTable:
        print('trip_items isn\'t set up yet: run migration/trip_items.sql first, then the report again.')
        sys.exit(1)
    if which == 'all-missing':
        chosen = [p for p in plan if p['kind'] == 'missing']
    else:
        nums = {int(x) for x in re.findall(r'\d+', which)}
        chosen = [p for p in plan if p['n'] in nums]
        unknown = nums - {p['n'] for p in chosen}
        if unknown:
            print(f'Not in the saved list: {sorted(unknown)}')
            sys.exit(1)
    if not chosen:
        print('Nothing to restore.')
        return
    if any(p['kind'] == 'differs' and p.get('table') != 'trip_items' for p in chosen):
        print('That list was made before trip_items existed. Run the report again, then restore.')
        sys.exit(1)
    today = datetime.date.today().isoformat()
    print('About to write:')
    for p in chosen:
        e = p['excel']
        if p['kind'] == 'missing':
            print(f'  [{p["n"]}] add to {p["trip"]}: {e["product_name"]} (FR €{money(e["eu_retail"])}, UK £{money(e["uk_retail"])}, sale £{money(e["sale_price"])}, qty {e["quantity"]}, {e["status"]})')
        else:
            print(f'  [{p["n"]}] fix on {p["trip"]}: {e["product_name"]}: ' + '; '.join(f'{d[1]} -> {d[2]}' for d in p['diffs']))
    if not yes and input('Type yes to write these to Supabase: ').strip().lower() != 'yes':
        print('Nothing written.')
        return
    for p in chosen:
        e = p['excel']
        if p['kind'] == 'missing':
            supa.insert('trip_items', {
                'trip_label': p['trip'], 'product_id': p.get('catalog_product_id'),
                'product_name': e['product_name'], 'brand': e.get('brand'),
                'fr_price': e.get('eu_retail'), 'uk_price': e.get('uk_retail'), 'sale_price': e.get('sale_price'),
                'quantity': int(e.get('quantity') or 1),
                'status': 'sold' if e.get('status') == 'sold' else 'stock',
                'profit': e.get('profit'), 'total_profit': e.get('total_profit'),
                'notes': f'Restored from Personal Shopping.xlsx on {today}',
            })
        else:
            col = {f[0]: f[1] for f in FIELDS}
            patch = {}
            for c, _, ev, _ in p['diffs']:
                patch[col.get(c, c)] = int(ev) if c == 'quantity' else ev
            patch['updated_at'] = datetime.datetime.now(datetime.timezone.utc).isoformat()
            supa.update('trip_items', p['row_id'], patch)
        print(f'  [{p["n"]}] done')
    print('Restored. Open the trips in the app to check them.')


if __name__ == '__main__':
    main()
