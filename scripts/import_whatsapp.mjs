#!/usr/bin/env node
// Loads WhatsApp group chat exports into the Marketplace (Supabase), from a Mac.
//
//   node scripts/import_whatsapp.mjs "<export folder>" --dry-run
//   SUPABASE_URL=https://xxxx.supabase.co SUPABASE_ANON_KEY=… node scripts/import_whatsapp.mjs "<export folder>"
//
// The parsing, grouping, watch/fashion sorting, message hashes, photo hashes and de-duplication
// are NOT written here: they're the "@mp-rules" block of index.html, read out of that file and run
// as is, so this script and the app's own "Import chats" button always follow the same rules and a
// later in-app import of one chat never adds what this script loaded. See "Marketplace" in CLAUDE.md.
//
// What it reads: a folder holding chat exports, either the laptop HTML export (one folder per chat:
// "<name>/<name>.html" + "<name>/media/…") or WhatsApp's own exports unzipped (a _chat.txt or
// "WhatsApp Chat with …txt" with its photos beside it), or CSV files. Nothing is ever copied into
// the repo: photos are shrunk into a cache folder outside it (--cache) and uploaded from there.
//
// Photos use macOS's built-in `sips` (no npm installs): one 144x128 copy to compute the photo hash
// (dHash, the same function the app uses), and an 800px JPEG (75%) for upload, plus a 360px
// thumbnail of each listing's first photo for the grid. Only kept, de-duplicated listings get
// photos, at most --max-photos (4) each. Requests and chat get none.
//
// Resumable: every message already imported (its hash in marketplace_messages) is skipped, rows
// are upserted on an id made from their first post, an occurrence already on a row is never added
// twice, and uploaded photos are remembered in the cache. Stop it any time and run it again.
//
// Options:
//   --dry-run            upload nothing; print what would be loaded and how much storage it needs
//   --months N           only messages from the last N months (by the newest message in the export)
//   --since YYYY-MM-DD   only messages on or after this day
//   --max-photos N       photos per listing (default 4, 0 = none)
//   --photo-size PX      long side of uploaded photos (default 800)
//   --quality Q          JPEG quality 1-100 (default 75)
//   --cache DIR          where shrunk photos and hashes are kept (default ~/.kickbros-marketplace-cache)
//   --reprocess          re-read every post of these exports with the current rules (after a rules
//                        change: prices, brands, links), rewrite their listings and remove the rows the
//                        new rules no longer make. Hide and Move to Watches/Fashion are kept, photos
//                        already uploaded aren't sent again, and chats not in this export are untouched.
//
// Group links: every invite's name is read from its own page (https://chat.whatsapp.com/<code>,
// og:title) on every real run, so the Groups section shows WhatsApp's name for the group, and an
// invite that no longer works ('' name) is left out of it.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const BUCKET = 'marketplace-images';
const FREE_STORAGE_BYTES = 1024 * 1024 * 1024;
const FREE_DB_BYTES = 500 * 1024 * 1024;

// ---------- options ----------
const argv = process.argv.slice(2);
const opt = { dryRun: false, reprocess: false, waBase: 'https://chat.whatsapp.com/', months: null, since: null, maxPhotos: 4, photoSize: 800, quality: 75, thumbSize: 360, cache: path.join(os.homedir(), '.kickbros-marketplace-cache'), dir: null };
for (let i = 0; i < argv.length; i++) {
  const a = argv[i];
  const next = () => { const v = argv[++i]; if (v == null) die('Missing value after ' + a); return v; };
  if (a === '--dry-run') opt.dryRun = true;
  else if (a === '--reprocess') opt.reprocess = true;
  else if (a === '--wa-base') opt.waBase = next();   // tests only: where invite pages are read from
  else if (a === '--months') opt.months = +next();
  else if (a === '--since') opt.since = next();
  else if (a === '--max-photos') opt.maxPhotos = +next();
  else if (a === '--photo-size') opt.photoSize = +next();
  else if (a === '--quality') opt.quality = +next();
  else if (a === '--cache') opt.cache = path.resolve(next());
  else if (a === '-h' || a === '--help') { console.log(fs.readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n')); process.exit(0); }
  else if (a.startsWith('--')) die('Unknown option ' + a);
  else opt.dir = path.resolve(a);
}
function die(msg) { console.error('\n' + msg + '\n'); process.exit(1); }
if (!opt.dir || !fs.existsSync(opt.dir)) die('Give the export folder, e.g.\n  node scripts/import_whatsapp.mjs "/Users/you/Documents/Whatsapp GCs/WAExport_…" --dry-run');
if (opt.since && !/^\d{4}-\d{2}-\d{2}$/.test(opt.since)) die('--since needs a date like 2026-06-01');
if (os.platform() !== 'darwin') die('This script uses macOS’s sips to read photos, so it needs a Mac.');

// ---------- the shared rules, straight out of index.html ----------
function loadRules() {
  const src = fs.readFileSync(path.join(HERE, '..', 'index.html'), 'utf8');
  const a = src.indexOf('// @mp-rules-start'), b = src.indexOf('// @mp-rules-end');
  if (a < 0 || b < a) die('Couldn’t find the @mp-rules block in index.html.');
  return new Function(src.slice(a, b) + '\nreturn MP;')();
}
const MP = loadRules();

// ---------- Supabase (REST, no client library) ----------
const SUPA_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const SUPA_KEY = process.env.SUPABASE_ANON_KEY || '';
const online = !!(SUPA_URL && SUPA_KEY);
if (!opt.dryRun && !online) die('Set SUPABASE_URL and SUPABASE_ANON_KEY (Settings in the app has both), or add --dry-run.');
const sleep = ms => new Promise(r => setTimeout(r, ms));
async function sbFetch(url, init, what) {
  for (let attempt = 1; ; attempt++) {
    let res;
    try {
      res = await fetch(url, Object.assign({}, init, { headers: Object.assign({ apikey: SUPA_KEY, Authorization: 'Bearer ' + SUPA_KEY }, init.headers || {}), signal: AbortSignal.timeout(60000) }));
    } catch (e) {
      if (attempt < 4) { await sleep(1500 * attempt); continue; }
      throw new Error(what + ': ' + e.message);
    }
    if (res.ok) return res;
    const body = await res.text();
    if ((res.status >= 500 || res.status === 429) && attempt < 4) { await sleep(2000 * attempt); continue; }
    if (/PGRST205|42P01|does not exist|Could not find the table/i.test(body)) throw new Error(what + ': the marketplace tables don’t exist yet. Run the SQL in CLAUDE.md → Marketplace first.');
    if (/Bucket not found/i.test(body)) throw new Error(what + ': the marketplace-images bucket doesn’t exist yet. Run the SQL in CLAUDE.md → Marketplace first.');
    throw new Error(what + ': HTTP ' + res.status + ' ' + body.slice(0, 300));
  }
}
async function fetchAll(table, select) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const res = await sbFetch(`${SUPA_URL}/rest/v1/${table}?select=${select}&order=${table === 'marketplace_messages' ? 'hash' : (table === 'marketplace_group_links' ? 'code' : 'id')}`, { headers: { Range: `${from}-${from + 999}`, 'Range-Unit': 'items' } }, 'Reading ' + table);
    const rows = await res.json();
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}
async function upsert(table, rows, conflict, ignore) {
  for (let i = 0; i < rows.length; i += 200) {
    await sbFetch(`${SUPA_URL}/rest/v1/${table}?on_conflict=${conflict}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Prefer: (ignore ? 'resolution=ignore-duplicates' : 'resolution=merge-duplicates') + ',return=minimal' },
      body: JSON.stringify(rows.slice(i, i + 200))
    }, 'Saving to ' + table);
  }
}
async function deleteWhere(table, col, values) {
  for (let i = 0; i < values.length; i += 100) {
    const list = values.slice(i, i + 100).map(v => '"' + String(v).replace(/"/g, '') + '"').join(',');
    await sbFetch(`${SUPA_URL}/rest/v1/${table}?${col}=in.(${encodeURIComponent(list)})`, { method: 'DELETE', headers: { Prefer: 'return=minimal' } }, 'Removing from ' + table);
  }
}
// WhatsApp's own name for a group, from its invite page. null when the page couldn't be read.
async function waName(code) {
  try {
    const res = await fetch(opt.waBase + code, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)', 'Accept-Language': 'en-GB,en;q=0.8' }, signal: AbortSignal.timeout(15000) });
    if (!res.ok) return null;
    return MP.waInviteName(await res.text());
  } catch (e) { return null; }
}
async function uploadPhoto(objectPath, file) {
  await sbFetch(`${SUPA_URL}/storage/v1/object/${BUCKET}/${objectPath}`, {
    method: 'POST', headers: { 'Content-Type': 'image/jpeg', 'x-upsert': 'true', 'cache-control': 'max-age=31536000' }, body: fs.readFileSync(file)
  }, 'Uploading a photo');
}

// ---------- cache (outside the repo) ----------
fs.mkdirSync(path.join(opt.cache, 'p'), { recursive: true });
fs.mkdirSync(path.join(opt.cache, 't'), { recursive: true });
const cacheFile = name => path.join(opt.cache, name);
function readJson(name, dflt) { try { return JSON.parse(fs.readFileSync(cacheFile(name), 'utf8')); } catch (e) { return dflt; } }
function writeJson(name, v) { fs.writeFileSync(cacheFile(name) + '.tmp', JSON.stringify(v)); fs.renameSync(cacheFile(name) + '.tmp', cacheFile(name)); }
const fileShaCache = readJson('file-sha.json', {});     // "path|size|mtime" → sha256 of the bytes
const dhashCache = readJson('dhash.json', {});          // sha → dHash hex (or null)
const projectRef = online ? (SUPA_URL.match(/^https?:\/\/([^.]+)/) || [])[1] || 'project' : 'none';
const uploadedName = 'uploaded-' + projectRef + '.json';
const uploaded = new Set(readJson(uploadedName, []));

function fileSha(file) {
  const st = fs.statSync(file);
  const k = file + '|' + st.size + '|' + st.mtimeMs;
  if (!fileShaCache[k]) fileShaCache[k] = crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
  return fileShaCache[k];
}
// sips works on many files at once. Each photo is first cloned to <sha>.<ext> (an APFS clone:
// instant, no extra space) so outputs from different chats can't collide; sips names its output
// after the file it really read, which is why a symlink doesn't do.
function sipsBatch(list, argsFor, outDir, outExt) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-mp-'));
  try {
    const links = list.map(({ sha, file }) => {
      const l = path.join(tmp, sha + path.extname(file).toLowerCase());
      if (!fs.existsSync(l)) { try { fs.copyFileSync(file, l, fs.constants.COPYFILE_FICLONE); } catch (e) { fs.copyFileSync(file, l); } }
      return l;
    });
    for (let i = 0; i < links.length; i += 150) {
      try { execFileSync('sips', [...argsFor, ...links.slice(i, i + 150), '--out', outDir], { stdio: 'ignore' }); }
      catch (e) { /* a broken image: the rest of the batch is still written */ }
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
  return list.map(({ sha }) => path.join(outDir, sha + '.' + outExt));
}
function readBmp(file) {
  const b = fs.readFileSync(file);
  const off = b.readUInt32LE(10), w = b.readInt32LE(18), hRaw = b.readInt32LE(22), bpp = b.readUInt16LE(28);
  const h = Math.abs(hRaw), ch = bpp / 8, stride = Math.floor((bpp * w + 31) / 32) * 4;
  const px = new Uint8Array(w * h * ch);
  for (let y = 0; y < h; y++) {
    const src = off + (hRaw > 0 ? h - 1 - y : y) * stride;
    b.copy(px, y * w * ch, src, src + w * ch);
  }
  return { px, w, h, ch };
}
function computeDhashes(files) {
  const todo = [];
  for (const f of files) { const sha = fileSha(f); if (!(sha in dhashCache)) todo.push({ sha, file: f }); }
  if (todo.length) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-mp-bmp-'));
    try {
      const outs = sipsBatch(todo, ['-z', String(MP.PHOTO_HASH_H), String(MP.PHOTO_HASH_W), '-s', 'format', 'bmp'], dir, 'bmp');
      todo.forEach((t, i) => {
        // sips keeps the input's name, so <sha>.jpg comes out as <sha>.jpg holding BMP data
        const cand = [outs[i], path.join(dir, t.sha + path.extname(t.file).toLowerCase())].find(x => fs.existsSync(x));
        if (!cand) { dhashCache[t.sha] = null; return; }
        try { const { px, w, h, ch } = readBmp(cand); dhashCache[t.sha] = MP.dhash(px, w, h, ch, true); } catch (e) { dhashCache[t.sha] = null; }
      });
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  return files.map(f => dhashCache[fileSha(f)] || null);
}
function shrink(list, size, quality, sub) {
  const todo = list.filter(x => !fs.existsSync(path.join(opt.cache, sub, x.sha + '.jpg')));
  if (todo.length) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'kb-mp-jpg-'));
    try {
      sipsBatch(todo, ['-Z', String(size), '-s', 'format', 'jpeg', '-s', 'formatOptions', String(quality)], dir, 'jpg');
      todo.forEach(t => {
        const cand = [path.join(dir, t.sha + '.jpg'), path.join(dir, t.sha + path.extname(t.file).toLowerCase())].find(x => fs.existsSync(x));
        if (cand) fs.renameSync(cand, path.join(opt.cache, sub, t.sha + '.jpg'));
      });
    } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
}

// ---------- finding the chats ----------
function findChats(root) {
  const found = [];
  const walk = (dir, depth) => {
    let ents;
    try { ents = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return; }
    for (const e of ents) {
      if (e.name.startsWith('.')) continue;
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (depth < 3 && e.name !== 'media') walk(p, depth + 1); continue; }
      const ext = path.extname(e.name).toLowerCase();
      if (ext === '.zip') { found.push({ zip: p }); continue; }
      if (ext === '.html' || ext === '.htm') {
        const head = fs.readFileSync(p, 'utf8').slice(0, 200000);
        if (/CHAT_MESSAGES_HTML|class="message-row/.test(head)) found.push({ file: p, kind: 'html' });
      } else if (ext === '.txt') {
        const head = fs.readFileSync(p, 'utf8').slice(0, 3000);
        if (/^‎?\[?\d{1,4}[./-]\d{1,2}[./-]\d{1,4},?\s+\d{1,2}:\d{2}/m.test(head)) found.push({ file: p, kind: 'txt' });
      } else if (ext === '.csv') found.push({ file: p, kind: 'csv' });
    }
  };
  walk(root, 0);
  return found;
}

// ---------- run ----------
const t0 = Date.now();
const fmt = n => Number(n).toLocaleString('en-GB');
const mb = n => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + ' MB';

(async () => {
  console.log(`\nKICKBROS marketplace import ${opt.dryRun ? '(dry run: nothing is uploaded)' : ''}`);
  console.log('Rules from index.html, version ' + MP.RULES_VERSION + ' · export: ' + opt.dir);
  const sources = findChats(opt.dir);
  const zips = sources.filter(s => s.zip);
  const chats = sources.filter(s => s.file);
  if (zips.length) console.log(`(${zips.length} .zip file(s) skipped: unzip them first, or use Import chats in the app)`);
  if (!chats.length) die('No chat exports found in that folder.');

  // Read every chat first: the time limit (--months) counts back from the newest message.
  const parsed = [];
  for (const src of chats) {
    const text = fs.readFileSync(src.file, 'utf8');
    for (const chat of MP.parseExport(text, path.basename(src.file))) parsed.push({ chat, dir: path.dirname(src.file), file: src.file });
  }
  // Two chats with the same name (GOYARD and GOYARD (2)) keep apart on screen.
  const seenNames = {};
  parsed.forEach(p => { const n = p.chat.name; seenNames[n] = (seenNames[n] || 0) + 1; if (seenNames[n] > 1) p.display = n + ' (' + seenNames[n] + ')'; });
  let since = opt.since;
  if (opt.months) {
    const newest = parsed.flatMap(p => p.chat.messages.map(m => m.ts)).sort().pop();
    if (newest) { const d = new Date(newest + ':00Z'); d.setUTCMonth(d.getUTCMonth() - opt.months); since = d.toISOString().slice(0, 10); }
  }
  if (since) console.log('Only messages from ' + since + ' on.');
  if (opt.reprocess && !online) die('--reprocess needs SUPABASE_URL and SUPABASE_ANON_KEY (it compares with what’s stored).');
  if (opt.reprocess) console.log('Reprocessing: every post in this export is read again with the current rules.');

  // What's already in Supabase.
  let existing = [], existingLinks = [], known = new Set();
  if (online) {
    process.stdout.write('Reading what’s already in Supabase… ');
    try {
      existing = await fetchAll('marketplace_posts', '*');
      existingLinks = await fetchAll('marketplace_group_links', '*');
      known = new Set((await fetchAll('marketplace_messages', 'hash')).map(r => r.hash));
      console.log(`${fmt(existing.length)} listings, ${fmt(known.size)} messages already imported.`);
    } catch (e) {
      if (!opt.dryRun) die(e.message);
      console.log('\n  ' + e.message + '\n  (dry run carries on as if Supabase were empty)');
      existing = []; existingLinks = []; known = new Set();
    }
  }
  // Everything was deleted in the app (Settings → Delete all marketplace data): photos too.
  if (online && !existing.length) uploaded.clear();
  // Reprocess: start from nothing and compare at the end, keeping what was set by hand.
  const before = new Map(existing.map(r => [r.id, r]));
  const linksBefore = new Map(existingLinks.map(l => [l.code, l]));
  if (opt.reprocess) known = new Set();
  const store = MP.createStore(opt.reprocess ? [] : existing);
  const linkStore = MP.createLinkStore(opt.reprocess ? [] : existingLinks);
  const keepHandMoves = row => {
    const old = before.get(row.id);
    if (opt.reprocess && old && old.section_set_by_user) { row.section = old.section; row.section_set_by_user = true; }
    return row;
  };
  const chatNewest = new Map();   // the chat's name on screen → its newest message in this export
  const photoFiles = new Map();   // row id → [{ file, sha }] waiting for upload
  const totals = { messages: 0, posts: 0, skipped: 0, items: 0, new: 0, merged: 0, already: 0, kinds: {}, photos: 0, photoBytes: 0, thumbBytes: 0, rowsWritten: 0 };

  for (let ci = 0; ci < parsed.length; ci++) {
    const { chat, dir } = parsed[ci];
    const r = MP.prepareChat(chat, { since, display: parsed[ci].display });
    totals.messages += chat.messages.length;
    const newest = chat.messages.reduce((a, m) => (m.ts > a ? m.ts : a), '');
    if (newest) chatNewest.set(chat.name, MP.isoOf(newest));
    const fresh = r.posts.filter(p => !MP.hashVariants(p.msgs[0]).some(h => known.has(h)));
    const freshKeys = new Set(fresh.map(p => p.key));
    totals.posts += r.posts.length;
    totals.skipped += r.posts.length - fresh.length;
    const items = r.items.filter(it => freshKeys.has(it.key.split('#')[0]));

    // Photo hashes for this chat's new posts, then merging.
    const withPhotos = items.filter(it => it.photos.length);
    const allFiles = [];
    withPhotos.forEach(it => it.photos.forEach(ph => { const f = path.join(dir, ph.file); if (fs.existsSync(f)) allFiles.push(f); }));
    const hashes = computeDhashes(allFiles);
    const hashOf = new Map(allFiles.map((f, i) => [f, hashes[i]]));
    const dirty = new Set();
    const counts = { new: 0, merged: 0, already: 0, listing: 0, request: 0, chat: 0, link: 0 };
    const postRow = new Map();
    for (const it of items) {
      const files = it.photos.map(ph => path.join(dir, ph.file)).filter(f => hashOf.has(f));
      it.photoHashes = files.map(f => hashOf.get(f)).filter(Boolean);
      const res = MP.addItem(store, it);
      counts[res.action]++;
      counts[it.kind]++;
      totals.kinds[it.kind] = (totals.kinds[it.kind] || 0) + 1;
      if (res.action !== 'already') dirty.add(res.row.id);
      if (!postRow.has(it.key.split('#')[0])) postRow.set(it.key.split('#')[0], res.row.id);
      // A listing's photos come from its first post that has any (a repost, or another seller's copy of
      // the same photo, adds none), at most --max-photos. The app's Import chats does the same.
      if (res.row.is_listing && files.length && !res.row.photos.length && !photoFiles.has(res.row.id)) {
        const list = photoFiles.get(res.row.id) || [];
        files.forEach(f => { const sha = fileSha(f); if (list.length < opt.maxPhotos && !list.some(x => x.sha === sha)) list.push({ file: f, sha }); });   // a repost's copies have new names, same bytes
        photoFiles.set(res.row.id, list);
      }
    }
    totals.items += items.length; totals.new += counts.new; totals.merged += counts.merged; totals.already += counts.already;
    const linkRows = new Set();
    r.links.filter(l => !known.has(l.occ.k.split(':')[0])).forEach(l => { const x = MP.addLink(linkStore, l); if (x.action !== 'already') linkRows.add(x.row.code); });

    // Photos for listings that have none yet: shrink now (dry run too: that's how the size is known).
    const rowsNeedingPhotos = [...dirty].map(id => store.rows.get(id)).filter(row => row.is_listing && !row.photos.length && photoFiles.has(row.id));
    const toShrink = [], thumbs = [];
    rowsNeedingPhotos.forEach(row => { const list = photoFiles.get(row.id); list.forEach(x => toShrink.push(x)); if (list[0]) thumbs.push(list[0]); });
    if (opt.maxPhotos > 0 && toShrink.length) {
      shrink(toShrink, opt.photoSize, opt.quality, 'p');
      shrink(thumbs, opt.thumbSize, 70, 't');
    }
    let uploadedNow = 0;
    for (const row of rowsNeedingPhotos) {
      const list = photoFiles.get(row.id).filter(x => fs.existsSync(path.join(opt.cache, 'p', x.sha + '.jpg')));
      const ids = [];
      for (const [i, x] of list.entries()) {
        const id = x.sha.slice(0, 32);
        const pFile = path.join(opt.cache, 'p', x.sha + '.jpg'), tFile = path.join(opt.cache, 't', x.sha + '.jpg');
        totals.photos++; totals.photoBytes += fs.statSync(pFile).size;
        if (i === 0 && fs.existsSync(tFile)) totals.thumbBytes += fs.statSync(tFile).size;
        if (!opt.dryRun) {
          if (!uploaded.has('p/' + id)) { await uploadPhoto('p/' + id + '.jpg', pFile); uploaded.add('p/' + id); uploadedNow++; }
          if (i === 0 && fs.existsSync(tFile) && !uploaded.has('t/' + id)) { await uploadPhoto('t/' + id + '.jpg', tFile); uploaded.add('t/' + id); }
        }
        ids.push(id);
      }
      row.photos = ids;
      photoFiles.delete(row.id);
    }
    if (!opt.dryRun) {
      writeJson(uploadedName, [...uploaded]);
      const rows = [...dirty].map(id => MP.dbRow(keepHandMoves(store.rows.get(id))));
      await upsert('marketplace_posts', rows, 'id');
      totals.rowsWritten += rows.length;
      // Saved now (before this chat's messages count as imported); their names are read at the end.
      const links = [...linkRows].map(code => MP.dbLinkRow(linkStore.get(code)));
      if (links.length) await upsert('marketplace_group_links', links, 'code');
      // Last, so a run that stops before this point redoes this chat (safely) next time.
      const msgRows = [];
      fresh.forEach(p => p.hashes.forEach(h => msgRows.push({ hash: h, post_id: postRow.get(p.key) || null, group_name: chat.name })));
      for (let i = 0; i < msgRows.length; i += 1000) await upsert('marketplace_messages', msgRows.slice(i, i + 1000), 'hash', true);
    }
    fresh.forEach(p => p.hashes.forEach(h => known.add(h)));
    const skipped = r.posts.length - fresh.length;
    console.log(`[${String(ci + 1).padStart(String(parsed.length).length)}/${parsed.length}] ${chat.name.slice(0, 38).padEnd(38)} ${fmt(chat.messages.length).padStart(5)} msgs · ${fmt(r.posts.length).padStart(4)} posts${skipped ? ` (${fmt(skipped)} done before)` : ''} → ${fmt(counts.listing)} listing items: ${fmt(counts.new)} new, ${fmt(counts.merged)} duplicates merged · ${counts.request} requests · ${counts.chat} chat${linkRows.size ? ` · ${linkRows.size} links` : ''}${uploadedNow ? ` · ${uploadedNow} photos up` : ''}`);
  }
  writeJson('file-sha.json', fileShaCache);
  writeJson('dhash.json', dhashCache);

  // ---------- group links: WhatsApp's own names ----------
  let namesFound = 0, namesGone = 0, namesUnread = 0;
  const allLinks = [...linkStore.values()];
  if (!opt.dryRun && allLinks.length) {
    process.stdout.write(`Reading the names of ${fmt(allLinks.length)} group invites… `);
    for (let i = 0; i < allLinks.length; i += 4) {
      const part = allLinks.slice(i, i + 4);
      const got = await Promise.all(part.map(l => waName(l.code)));
      part.forEach((l, j) => {
        const old = linksBefore.get(l.code);
        if (got[j] == null) { namesUnread++; l.group_name = old && old.group_name != null && !opt.reprocess ? old.group_name : (l.group_name ?? null); return; }
        l.group_name = got[j];
        if (got[j]) namesFound++; else namesGone++;
      });
    }
    console.log(`${fmt(namesFound)} named, ${fmt(namesGone)} no longer work${namesUnread ? `, ${fmt(namesUnread)} couldn’t be read (tried again next run)` : ''}.`);
    await upsert('marketplace_group_links', allLinks.map(MP.dbLinkRow), 'code');
  }

  // ---------- reprocess: rows the new rules no longer make ----------
  // Only rows wholly from chats in this export, and no newer than it (a later in-app import of the
  // same chat isn't in these files, so it isn't judged by them).
  const fromThisExport = occs => occs.length && occs.every(o => chatNewest.has(o.g) && String(o.t) <= chatNewest.get(o.g));
  let removedRows = 0, removedLinks = 0;
  if (opt.reprocess && !opt.dryRun) {
    const goneRows = existing.filter(r => !store.rows.has(r.id) && fromThisExport(Array.isArray(r.occurrences) ? r.occurrences : [])).map(r => r.id);
    const goneLinks = existingLinks.filter(l => !linkStore.has(l.code) && fromThisExport(Array.isArray(l.occurrences) ? l.occurrences : [])).map(l => l.code);
    await deleteWhere('marketplace_posts', 'id', goneRows);
    await deleteWhere('marketplace_group_links', 'code', goneLinks);
    removedRows = goneRows.length; removedLinks = goneLinks.length;
    console.log(`Removed ${fmt(removedRows)} old listings/rows and ${fmt(removedLinks)} links the current rules no longer make.`);
  }

  // ---------- summary ----------
  const rows = [...store.rows.values()];
  const L = rows.filter(r => r.is_listing);
  const cur = {};
  L.filter(r => r.price != null).forEach(r => { cur[r.currency] = (cur[r.currency] || 0) + 1; });
  const links = [...linkStore.values()];
  const linkMentions = links.reduce((a, l) => a + l.occurrences.length, 0);
  const dbBytes = rows.reduce((a, r) => a + JSON.stringify(MP.dbRow(r)).length, 0) + known.size * 90 + links.reduce((a, l) => a + JSON.stringify(MP.dbLinkRow(l)).length, 0);
  const storeBytes = totals.photoBytes + totals.thumbBytes;
  const pending = opt.dryRun ? '' : ' (uploaded)';
  console.log(`
Summary${opt.dryRun ? ' (dry run)' : ''} — ${((Date.now() - t0) / 1000).toFixed(0)}s
  Chats                 ${fmt(parsed.length)}
  Messages              ${fmt(totals.messages)}
  Posts                 ${fmt(totals.posts)}${totals.skipped ? ` (${fmt(totals.skipped)} imported before, skipped)` : ''}
  Items                 ${fmt(totals.items)}  (a dealer's list is one item per line)
    listings            ${fmt(totals.kinds.listing || 0)}
    requests (WTB)      ${fmt(totals.kinds.request || 0)}
    chat                ${fmt(totals.kinds.chat || 0)}
    invite-link posts   ${fmt(totals.kinds.link || 0)}
  Duplicates merged     ${fmt(totals.merged)}
  Listings after de-dup ${fmt(L.length)}  (fashion ${fmt(L.filter(r => r.section === 'fashion').length)} · watches ${fmt(L.filter(r => r.section === 'watch').length)})
    priced              ${fmt(L.filter(r => r.price != null).length)}  (${Object.keys(cur).sort((a, b) => cur[b] - cur[a]).map(c => c + ' ' + fmt(cur[c])).join(' · ')})
    with no brand       ${fmt(L.filter(r => !r.brand).length)}  (left out on screen unless “Show listings with no brand” is ticked)
    watch references    ${fmt(new Set(L.filter(r => r.section === 'watch' && r.watch_ref).map(r => MP.refBase(r.watch_ref))).size)}
  Requests / chat rows  ${fmt(rows.filter(r => r.kind === 'request').length)} / ${fmt(rows.filter(r => r.kind !== 'listing' && r.kind !== 'request').length)}
  Discount posts        ${fmt(rows.filter(r => MP.discountOf && MP.discountOf(r.raw_text, { kind: r.kind, posted: r.last_seen })).length)}  (the app's Discounts section; listings among them are left out of WTS)
  Group links           ${fmt(links.length)} distinct (${fmt(linkMentions)} mentions)${opt.dryRun ? '' : ` · ${fmt(namesFound)} named, ${fmt(namesGone)} no longer work`}
  Photos${pending.padEnd(16)}${fmt(totals.photos)} for ${fmt(L.filter(r => r.photos && r.photos.length).length)} listings = ${mb(totals.photoBytes)} + thumbnails ${mb(totals.thumbBytes)} = ${mb(storeBytes)}
  Storage               ${mb(storeBytes)} of the free plan's 1 GB (${(storeBytes / FREE_STORAGE_BYTES * 100).toFixed(1)}%) — ${storeBytes < FREE_STORAGE_BYTES * 0.8 ? 'fits' : 'too close or over: use --max-photos, --photo-size or --months'}
  Database              about ${mb(dbBytes)} of rows of the free plan's 500 MB (${(dbBytes / FREE_DB_BYTES * 100).toFixed(1)}%)
  Shrunk photos cached  ${opt.cache}
`);
  if (opt.dryRun) console.log('Nothing was uploaded. Run again without --dry-run (with SUPABASE_URL and SUPABASE_ANON_KEY set) to load it.\n');
})().catch(e => { console.error('\nStopped: ' + e.message + '\nRun the same command again to carry on where it stopped.\n'); process.exit(1); });
