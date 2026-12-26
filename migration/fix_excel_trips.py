#!/usr/bin/env python3
"""
Make each Excel-era trip in trip_items match the real tables of "Personal Shopping.xlsx".

Written 2026-12-26 after the user reported items missing from trips and profit looking low. What
it found and fixes (see CLAUDE.md, "Trip items"):
  - PARIS JAN 2025 was imported with its "What I could've gotten" table as real sales (the
    importer looked only three rows above a table for that heading); later 12 rows were deleted,
    leaving a mix. The real trip is the first table: 10 items, £11,835, £578.21 profit.
  - PARIS MAY 2025 was never imported (not in import_trips.py's sheet list).
  - "From catalog" (before trip_items) moved a sold item off its trip (FEB 2026's Navy Cisalpin
    went to PARIS 1ST DEC); other rows were deleted or had profit re-saved at a later rate.

Matching is by figures (FR, UK, sale, quantity), so a row renamed in the app still matches. Rows
on a trip that match only a what-if table are taken off; anything else not in Excel is left alone
and listed. Restored rows get a note saying where they came from.

    SUPABASE_URL=... SUPABASE_ANON_KEY=... python3 migration/fix_excel_trips.py "Personal Shopping.xlsx"
    ... --apply     write it (saves every trip item first, and an undo file, in ~/.kickbros-restore)

Never prints keys.
"""
import json, os, re, sys, unicodedata, datetime, urllib.request
import openpyxl

URL = (os.environ.get('SUPABASE_URL') or '').rstrip('/')
KEY = os.environ.get('SUPABASE_ANON_KEY') or ''
XLSX = next((a for a in sys.argv[1:] if not a.startswith('--')), os.path.expanduser('~/Downloads/Personal Shopping.xlsx'))
SHEETS = ['1st time', 'PARIS JAN 2025', 'PARIS MAY 2025', 'PARIS JUNE 2025', 'PARIS JULY 2025',
          'PARIS DECEMBER 2025', 'SALES MISSED PARIS MID JULY 202', 'PARIS JANUARY 2026', 'PARIS FEB 2026']
SKIP = ("what i could", "realistic")
BRANDS = [(r'\bdior\b', 'Dior'), (r'\blv\b|louis\s*vuitton', 'Louis Vuitton'), (r'\bgoyard\b', 'Goyard'),
          (r'\bchanel\b', 'Chanel'), (r'herm[eè]s', 'Hermes'), (r'loro\s*pian[ao]', 'Loro Piana'),
          (r'tom\s*ford', 'Tom Ford'), (r'\bprada\b', 'Prada'), (r'swatch', 'Swatch')]

def brand_of(n):
    for p, b in BRANDS:
        if re.search(p, n.lower()): return b
    return None
def num(v): return float(v) if isinstance(v, (int, float)) else None
def norm(s): return re.sub(r'[^a-z0-9]+', ' ', unicodedata.normalize('NFKD', str(s or '')).encode('ascii', 'ignore').decode().lower()).strip()
def eq(a, b): return (a is None and b is None) or (a is not None and b is not None and abs(float(a) - float(b)) < 0.011)

def parse():
    wb = openpyxl.load_workbook(XLSX, data_only=True)
    real, whatif = {}, {}
    for name in SHEETS:
        rows = list(wb[name].iter_rows(values_only=True))
        default = 'stock' if 'sales missed' in name.lower() else 'sold'
        prev_end, i = 0, 0
        real[name], whatif[name] = [], []
        while i < len(rows):
            r = rows[i]
            if len(r) > 1 and isinstance(r[1], str) and r[1].strip().lower() == 'eu retail':
                texts = ' '.join(str(c).lower() for k in range(prev_end, i + 1) for c in rows[k] if isinstance(c, str))
                skip = any(m in texts for m in SKIP)
                status = 'stock' if 'stock only' in texts else default
                j = i + 1
                while j < len(rows) and rows[j][0] not in (None, '') and str(rows[j][0]).strip():
                    x = rows[j]; q = num(x[7]) or 1
                    item = dict(xrow=j + 1, name=str(x[0]).strip(), fr=num(x[1]), uk=num(x[3]), sale=num(x[5]),
                                profit=num(x[6]), qty=int(q), total=num(x[8]) if num(x[8]) is not None else (num(x[6]) or 0) * q,
                                status=status)
                    (whatif if skip else real)[name].append(item)
                    j += 1
                prev_end, i = j, j
            else:
                i += 1
    return real, whatif

def req(method, path, body=None, prefer=None):
    h = {'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Content-Type': 'application/json'}
    if prefer: h['Prefer'] = prefer
    r = urllib.request.Request(URL + '/rest/v1/' + path, method=method, headers=h,
                               data=json.dumps(body).encode() if body is not None else None)
    with urllib.request.urlopen(r, timeout=60) as res:
        t = res.read()
        return json.loads(t) if t else None

def read_all(table):
    out = []
    while True:
        h = {'apikey': KEY, 'Authorization': 'Bearer ' + KEY, 'Range-Unit': 'items', 'Range': f'{len(out)}-{len(out) + 999}'}
        r = urllib.request.Request(f'{URL}/rest/v1/{table}?select=*&order=created_at.asc', headers=h)
        with urllib.request.urlopen(r, timeout=60) as res:
            rows = json.loads(res.read())
        out += rows
        if len(rows) < 1000:
            return out

def main():
    apply = '--apply' in sys.argv
    if not URL or not KEY:
        sys.exit('Set SUPABASE_URL and SUPABASE_ANON_KEY.')
    TI, P = read_all('trip_items'), read_all('products')
    real, whatif = parse()
    inserts, updates, deletes, notes = [], [], [], []
    for trip in SHEETS:
        E = real[trip]; S = [r for r in TI if r['trip_label'] == trip]
        print(f'\n== {trip}: Excel {len(E)} real rows ({sum(e["sale"]*e["qty"] for e in E if e["status"]=="sold" and e["sale"]):,.2f} rev, '
              f'{sum(e["total"] for e in E if e["status"]=="sold"):,.2f} profit), app {len(S)} rows')
        pairs, freeE, freeS = [], list(E), list(S)
        def take(test):
            for e in list(freeE):
                cands = [s for s in freeS if test(e, s)]
                if not cands: continue
                cands.sort(key=lambda s: (norm(s['product_name']) != norm(e['name']),))
                s = cands[0]; pairs.append((e, s)); freeE.remove(e); freeS.remove(s)
        take(lambda e, s: eq(e['fr'], s['fr_price']) and eq(e['uk'], s['uk_price']) and eq(e['sale'], s['sale_price']) and e['qty'] == s['quantity'] and eq(e['total'], s['total_profit']))
        take(lambda e, s: eq(e['fr'], s['fr_price']) and eq(e['uk'], s['uk_price']) and eq(e['sale'], s['sale_price']) and e['qty'] == s['quantity'])
        take(lambda e, s: norm(e['name']) == norm(s['product_name']) and eq(e['fr'], s['fr_price']) and eq(e['uk'], s['uk_price']))
        take(lambda e, s: eq(e['fr'], s['fr_price']) and eq(e['uk'], s['uk_price']) and eq(e['sale'], s['sale_price']))
        take(lambda e, s: norm(e['name']) == norm(s['product_name']) and eq(e['fr'], s['fr_price']) and eq(e['sale'], s['sale_price']))
        for e, s in pairs:
            patch = {}
            if not eq(e['sale'], s['sale_price']): patch['sale_price'] = e['sale']
            if e['qty'] != s['quantity']: patch['quantity'] = e['qty']
            if not eq(e['total'], s['total_profit']): patch['total_profit'] = e['total']
            if e['profit'] is not None and not eq(e['profit'], s['profit']): patch['profit'] = e['profit']
            if e['status'] != s['status']: patch['status'] = e['status']
            if patch:
                old = {k: s[k] for k in patch}
                updates.append(dict(id=s['id'], trip=trip, name=s['product_name'], patch=patch, old=old, xrow=e['xrow']))
                print(f"   fix   {s['product_name'][:38]:38} (Excel row {e['xrow']}): " + ', '.join(f"{k} {old[k]} -> {v}" for k, v in patch.items()))
        base_created = min([s['created_at'] for s in S] or ['2026-08-17T03:10:00+00:00'])
        for e in freeE:
            # link to a catalog product: same-name row on this trip, else a product with the same name and prices
            pid = next((s['product_id'] for s in S if norm(s['product_name']) == norm(e['name']) and s['product_id']), None)
            if not pid:
                c = [p for p in P if norm(p['product_name']) == norm(e['name'])]
                c2 = [p for p in c if eq(p['eu_retail'], e['fr']) and eq(p['uk_retail'], e['uk'])]
                pick = c2 if c2 else c
                pid = pick[0]['id'] if len(pick) == 1 else (sorted(pick, key=lambda p: p['trip_label'] is not None)[0]['id'] if pick else None)
            row = dict(trip_label=trip, product_id=pid, product_name=e['name'], brand=brand_of(e['name']),
                       fr_price=e['fr'], uk_price=e['uk'], sale_price=e['sale'], quantity=e['qty'], status=e['status'],
                       profit=e['profit'], total_profit=e['total'], created_at=base_created,
                       notes='Restored from Personal Shopping.xlsx (' + trip + ', row ' + str(e['xrow']) + ') on 26 Dec 2026')
            inserts.append(row)
            pn = next((p['product_name'] + ' [' + str(p['trip_label']) + ']' for p in P if p['id'] == pid), 'no catalog product')
            print(f"   add   {e['name'][:38]:38} (Excel row {e['xrow']}) {e['status']} FR {e['fr']} UK {e['uk']} sale {e['sale']} x{e['qty']} profit {e['total']:.2f}  -> linked to {pn}")
        for s in freeS:
            w = next((x for x in whatif[trip] if eq(x['fr'], s['fr_price']) and eq(x['uk'], s['uk_price']) and eq(x['sale'], s['sale_price']) and x['qty'] == s['quantity']), None)
            if w:
                deletes.append(dict(row=s, why=f"only in the \"What I could've gotten\" table (Excel row {w['xrow']}, {w['name']})"))
                print(f"   take off {s['product_name'][:35]:35} sale {s['sale_price']} x{s['quantity']}: only in the what-if table (row {w['xrow']} {w['name']})")
            else:
                notes.append((trip, s)); print(f"   ?? left alone: {s['product_name']} (not in Excel)")
    print(f'\n{len(inserts)} to add, {len(updates)} to fix, {len(deletes)} to take off, {len(notes)} left alone')
    if not apply: return
    stamp = datetime.datetime.now().strftime('%Y-%m-%d-%H%M%S')
    d = os.path.expanduser('~/.kickbros-restore'); os.makedirs(d, exist_ok=True)
    undo = dict(made=stamp, before_trip_items=TI, inserted_ids=[], updates=updates, deleted=[x['row'] for x in deletes])
    path = os.path.join(d, f'trips-fix-{stamp}.json')
    json.dump(undo, open(path, 'w'), indent=1, default=str)
    for u in updates:
        req('PATCH', 'trip_items?id=eq.' + u['id'], dict(u['patch'], updated_at=datetime.datetime.utcnow().isoformat() + 'Z'))
    for row in inserts:
        out = req('POST', 'trip_items', row, prefer='return=representation')
        undo['inserted_ids'].append(out[0]['id'])
        json.dump(undo, open(path, 'w'), indent=1, default=str)
    for x in deletes:
        req('DELETE', 'trip_items?id=eq.' + x['row']['id'])
    json.dump(undo, open(path, 'w'), indent=1, default=str)
    print('Applied. Undo file:', path)

main()
