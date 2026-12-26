#!/usr/bin/env python3
"""
Nightly backup of every app table to the private Supabase Storage bucket `backups`, as one
gzipped JSON file per day (db/YYYY-MM-DD.json.gz). Keeps the last 30 days, plus the first
backup of every month for good (since 2026-12-26: the business's own records, so a problem
noticed months later can still be checked against what the data was then); deletes the rest.
Run by .github/workflows/backup.yml; stdlib only.

Env:
  SUPABASE_URL           https://xxxxx.supabase.co
  SUPABASE_SERVICE_KEY   the service_role (or sb_secret_) key: a GitHub Actions secret only,
                         never in the app or the repo. The bucket has no anon access, so only
                         this key can read or write it.

This repo is public and so are its Actions logs: this prints table names, row counts and the
file size, never a row, a key or a URL. Backups are never workflow artifacts or repo files.

Restoring: download the day's file from Supabase (Storage -> backups -> db), gunzip it, and each
table's rows are under "tables". Ask before writing any of it back.
"""

import datetime
import gzip
import json
import os
import sys
import urllib.error
import urllib.request

# Same list as BACKUP_TABLES in index.html. [table, column to page in order of]
TABLES = [
    ('products', 'id'), ('trip_items', 'id'), ('trip_items_history', 'id'), ('trip_missed_orders', 'id'), ('trips', 'trip_label'),
    ('clients', 'id'), ('client_requests', 'id'), ('brand_profiles', 'domain'), ('tracked_hotels', None),
    ('flight_prices', 'id'), ('hotel_prices', 'id'), ('scan_progress', 'id'),
    ('marketplace_posts', 'id'), ('marketplace_messages', 'hash'), ('marketplace_group_links', 'code'),
    ('marketplace_images', 'key'), ('marketplace_wtb', 'id'), ('lookbooks', 'id'),
    ('content_pitches', 'id'), ('content_days', 'day'), ('content_runs', 'id'), ('content_items', 'id'), ('content_sightings', 'id'),
    ('content_post_ideas', 'id'), ('content_celebrities', 'id'), ('content_players', 'name'), ('content_sources', 'name'),
    ('content_seen_posts', 'short_code'), ('content_our_photos', 'id'),
]
BUCKET = 'backups'
FOLDER = 'db'
KEEP_DAYS = 30
PAGE = 1000


class HttpError(Exception):
    def __init__(self, code, body):
        super().__init__(f'HTTP {code}')
        self.code = code
        self.body = body


def call(method, url, key, body=None, content_type='application/json', extra=None):
    headers = {'apikey': key}
    # A legacy service_role key is a JWT and goes in Authorization too; a new sb_secret_ key is
    # only accepted in apikey.
    if key.startswith('eyJ'):
        headers['Authorization'] = 'Bearer ' + key
    if body is not None:
        headers['Content-Type'] = content_type
    headers.update(extra or {})
    data = body if isinstance(body, (bytes, type(None))) else json.dumps(body).encode()
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=120) as res:
            text = res.read()
            return json.loads(text) if text else None
    except urllib.error.HTTPError as e:
        raise HttpError(e.code, e.read().decode(errors='replace'))


def missing_table(e):
    return e.code == 404 and ('PGRST205' in e.body or '42P01' in e.body)


def read_table(base, key, table, order):
    rows = []
    offset = 0
    while True:
        q = f'{base}/rest/v1/{table}?select=*&offset={offset}&limit={PAGE}' + (f'&order={order}' if order else '')
        try:
            page = call('GET', q, key)
        except HttpError as e:
            if order and e.code == 400 and '42703' in e.body:   # no such column: read in table order
                order = None
                continue
            raise
        rows.extend(page or [])
        if not page or len(page) < PAGE:
            return rows
        offset += PAGE


def main():
    base = (os.environ.get('SUPABASE_URL') or '').rstrip('/')
    key = os.environ.get('SUPABASE_SERVICE_KEY') or ''
    if not base or not key:
        print('SUPABASE_URL and SUPABASE_SERVICE_KEY must both be set (repository secrets).')
        sys.exit(1)

    tables, missing, failed = {}, [], []
    for table, order in TABLES:
        try:
            tables[table] = read_table(base, key, table, order)
            print(f'  {table}: {len(tables[table])} rows')
        except HttpError as e:
            if missing_table(e):
                missing.append(table)
                print(f'  {table}: not set up, skipped')
            else:
                failed.append(table)
                print(f'  {table}: FAILED ({e.code})')
        except Exception as e:  # network
            failed.append(table)
            print(f'  {table}: FAILED ({type(e).__name__})')

    now = datetime.datetime.now(datetime.timezone.utc)
    doc = {'app': 'kickbros-product-search', 'exported_at': now.isoformat(), 'tables': tables,
           'missing_tables': missing, 'failed_tables': failed}
    blob = gzip.compress(json.dumps(doc, default=str).encode(), compresslevel=9)
    name = f'{FOLDER}/{now.date().isoformat()}.json.gz'
    try:
        call('POST', f'{base}/storage/v1/object/{BUCKET}/{name}', key, blob, 'application/gzip', {'x-upsert': 'true'})
    except HttpError as e:
        hint = ' (does the "backups" bucket exist? see CLAUDE.md, "Backups")' if e.code in (400, 404) else ''
        print(f'Upload FAILED: HTTP {e.code}{hint}')
        sys.exit(1)
    print(f'Uploaded {name}: {sum(len(r) for r in tables.values())} rows, {len(blob) / 1048576:.2f} MB')

    # Keep the last KEEP_DAYS days, and the first backup of each month for good.
    cutoff = (now.date() - datetime.timedelta(days=KEEP_DAYS)).isoformat()
    try:
        listed = call('POST', f'{base}/storage/v1/object/list/{BUCKET}', key,
                      {'prefix': FOLDER, 'limit': 1000, 'offset': 0, 'sortBy': {'column': 'name', 'order': 'asc'}}) or []
        names = sorted(o.get('name', '') for o in listed if o.get('name', '').endswith('.json.gz'))
        first_of_month = {}
        for n in names:
            first_of_month.setdefault(n[:7], n)   # 'YYYY-MM' -> that month's earliest file
        keep_monthly = set(first_of_month.values())
        old = [f'{FOLDER}/{n}' for n in names if n[:10] < cutoff and n not in keep_monthly]
        if old:
            call('DELETE', f'{base}/storage/v1/object/{BUCKET}', key, {'prefixes': old})
        print(f'Kept {len(names) - len(old)} backups ({len(keep_monthly)} monthly kept for good), '
              f'deleted {len(old)} older than {KEEP_DAYS} days.')
    except HttpError as e:
        print(f'Clearing old backups FAILED: HTTP {e.code} (today\'s backup is saved)')
        sys.exit(1)

    if failed:
        print(f'{len(failed)} table(s) couldn\'t be read: ' + ', '.join(failed))
        sys.exit(1)


if __name__ == '__main__':
    main()
