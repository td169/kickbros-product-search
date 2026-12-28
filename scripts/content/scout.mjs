#!/usr/bin/env node
// KickBros Content scout: the plumbing the weekly cloud task (docs/content-scout-task.md) runs.
// Claude does the looking and identifying; this script talks to Apify, Serper and Supabase, and
// keeps the run's working files in ~/.kickbros-content/<run id>/ (never in this repo: they're
// other people's photos). Node 18+, no npm packages.
//
//   node scripts/content/scout.mjs start [--limit N]     pool check, stale pitches archived, run row
//   node scripts/content/scout.mjs start --players N --run ID
//                                                         a run asked for from the Hub ("Run it"): N
//                                                         pitches whatever the pool holds, into the
//                                                         run row the GitHub job opened
//   node scripts/content/scout.mjs fetch [--per-account N] [--clubs N] [--monthly]
//                                                         Instagram, last 7 days, photos downloaded
//   node scripts/content/scout.mjs fetch --reuse          rebuild posts.json from this run's Apify
//                                                         results already paid for (no new scrape)
//   node scripts/content/scout.mjs images --query "..."  Google Images (Serper), fallback only
//   node scripts/content/scout.mjs search --query "..." [--gl gb|fr] [--num N]
//   node scripts/content/scout.mjs page --url URL         a product page's title, image, price, sku
//   node scripts/content/scout.mjs save --file pitches.json [--dry-run]
//   node scripts/content/scout.mjs finish --summary-file summary.md [--failed]
//   node scripts/content/scout.mjs status                 the newest run and the pool
//   node scripts/content/scout.mjs sheet                  is the content-sheets function set up?
//   node scripts/content/scout.mjs sheet --import [--real] the sheet's first import (a dry run
//                                                         unless --real: counts only)
//
// Environment: SUPABASE_URL, SUPABASE_ANON_KEY (always), APIFY_TOKEN (fetch), SERPER_API_KEY
// (images, search). Nothing here prints a key.

import fs from 'fs';
import os from 'os';
import path from 'path';
import crypto from 'crypto';

const POOL_TARGET = 21;           // pitches kept available
const STALE_DAYS = 28;            // unpicked this long = archived
const ACTOR = 'apify~instagram-post-scraper';
// Apify's price for this actor on the free plan (2026-12-22): $0.0017 a post plus $0.001 for the
// detailed data (every carousel slide, tagged accounts). Used only when the run doesn't say.
const PRICE_PER_POST = 0.0027;
const AGENCY_RE = /(getty|gettyimages|alamy|shutterstock|reuters|apnews|\bap\.org|pa\.media|paimages|pamediagroup|afp|imago|sipa|mirrorpix|offside|actionimages|backpage|prosports|iconsport|icon-sport|panoramic|bestimage|splashnews|backgrid|zumapress|zuma|nurphoto|dpa|anp\.nl|kyodo|efe\.com|lapresse|istockphoto|dreamstime|depositphotos|123rf|adobestock|stock\.adobe|bigstock|agefotostock|eyevine|rex-?features|wenn|newspix|camerapress|sportsfile|sportimage|focusimages|marcabrothers|cordon)/i;
const BASE = path.join(os.homedir(), '.kickbros-content');

const args = process.argv.slice(2);
const cmd = args[0];
const opt = (name, dflt) => { const i = args.indexOf('--' + name); return i < 0 ? dflt : (args[i + 1] && !args[i + 1].startsWith('--') ? args[i + 1] : true); };
const die = (msg) => { console.error(msg); process.exit(1); };
const env = (k) => (process.env[k] || '').trim();
const out = (o) => console.log(typeof o === 'string' ? o : JSON.stringify(o, null, 2));

// ---- run state (which run we're in, its cost so far) ----
const stateFile = path.join(BASE, 'current-run.json');
function readState() { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch (e) { return null; } }
function writeState(s) { fs.mkdirSync(BASE, { recursive: true }); fs.writeFileSync(stateFile, JSON.stringify(s, null, 2)); }
function runDir(s) { const d = path.join(BASE, s.run_id); fs.mkdirSync(d, { recursive: true }); return d; }
function needState() { const s = readState(); if (!s) die('No run started: run "start" first.'); return s; }

// ---- Supabase (REST + Storage, anon key) ----
function sbHeaders(extra = {}) {
  const key = env('SUPABASE_ANON_KEY');
  if (!env('SUPABASE_URL') || !key) die('SUPABASE_URL and SUPABASE_ANON_KEY must be set.');
  const h = { apikey: key, ...extra };
  if (key.startsWith('eyJ')) h.Authorization = 'Bearer ' + key;
  return h;
}
const sbBase = () => env('SUPABASE_URL').replace(/\/+$/, '');
async function rest(method, p, body, extra = {}) {
  const res = await fetch(sbBase() + '/rest/v1/' + p, {
    method, headers: sbHeaders({ 'Content-Type': 'application/json', ...extra }),
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) {
    if (/PGRST205|42P01/.test(text)) die('The Content tables are missing: run migration/content.sql in the Supabase SQL editor.');
    throw new Error(method + ' ' + p.split('?')[0] + ' ' + res.status + ': ' + text.slice(0, 300));
  }
  return text ? JSON.parse(text) : null;
}
async function restAll(table, query) {
  const all = [];
  for (let off = 0; ; off += 1000) {
    const rows = await rest('GET', table + '?' + query + '&limit=1000&offset=' + off);
    all.push(...rows);
    if (rows.length < 1000) return all;
  }
}
async function upload(bucket, objectPath, buf, type) {
  const res = await fetch(sbBase() + '/storage/v1/object/' + bucket + '/' + objectPath.split('/').map(encodeURIComponent).join('/'), {
    method: 'POST', headers: sbHeaders({ 'Content-Type': type, 'x-upsert': 'true' }), body: buf,
  });
  if (!res.ok) {
    const t = await res.text();
    if (/bucket not found/i.test(t)) die('The content-photos bucket is missing: run migration/content.sql.');
    throw new Error('upload ' + objectPath + ' ' + res.status + ': ' + t.slice(0, 200));
  }
}
async function sheetsFn(action, extra = {}) {
  // The content-sheets Edge Function keeps the Backlog sheet in step. Not deployed or not set up
  // yet: say so and carry on (the Hub is the source of truth either way).
  try {
    const res = await fetch(sbBase() + '/functions/v1/content-sheets', {
      method: 'POST', headers: sbHeaders({ 'Content-Type': 'application/json' }), body: JSON.stringify({ action, ...extra }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { ok: false, status: res.status, ...data };
    return data;
  } catch (e) { return { ok: false, message: String(e.message || e) }; }
}

// ---- helpers ----
const day = (d) => new Date(d).toISOString().slice(0, 10);
const londonDay = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const sheetDate = (iso) => { const d = new Date(iso + 'T12:00:00Z'); return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).replace(/Sept/, 'Sep'); };
function igHandle(urlOrHandle) {
  const s = String(urlOrHandle || '').trim();
  const m = s.match(/instagram\.com\/([A-Za-z0-9._]+)/i);
  const h = m ? m[1] : s.replace(/^@/, '');
  return /^[A-Za-z0-9._]{1,30}$/.test(h) && !/^(p|reel|reels|explore|stories)$/i.test(h) ? h : null;
}
async function serper(endpoint, body) {
  const key = env('SERPER_API_KEY');
  if (!key) die('SERPER_API_KEY isn\'t set.');
  const res = await fetch('https://google.serper.dev/' + endpoint, { method: 'POST', headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const s = readState();
  if (s) { s.serper_searches = (s.serper_searches || 0) + 1; writeState(s); }
  if (!res.ok) throw new Error('Serper ' + endpoint + ' ' + res.status + ': ' + (await res.text()).slice(0, 200));
  return res.json();
}
async function download(url, file) {
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15' } });
  if (!res.ok) throw new Error('download ' + res.status);
  const buf = Buffer.from(await res.arrayBuffer());
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, buf);
  return { bytes: buf.length, type: res.headers.get('content-type') || '', ...imageSize(buf) };
}
// Width/height from a JPEG/PNG/WebP header, no image library needed.
function imageSize(b) {
  try {
    if (b[0] === 0x89 && b[1] === 0x50) return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
    if (b.slice(0, 4).toString() === 'RIFF' && b.slice(8, 12).toString() === 'WEBP') {
      const f = b.slice(12, 16).toString();
      if (f === 'VP8 ') return { w: b.readUInt16LE(26) & 0x3fff, h: b.readUInt16LE(28) & 0x3fff };
      if (f === 'VP8L') { const n = b.readUInt32LE(21); return { w: (n & 0x3fff) + 1, h: ((n >> 14) & 0x3fff) + 1 }; }
      if (f === 'VP8X') return { w: 1 + b.readUIntLE(24, 3), h: 1 + b.readUIntLE(27, 3) };
    }
    if (b[0] === 0xff && b[1] === 0xd8) {
      let i = 2;
      while (i < b.length) {
        if (b[i] !== 0xff) { i++; continue; }
        const m = b[i + 1];
        if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return { h: b.readUInt16BE(i + 5), w: b.readUInt16BE(i + 7) };
        i += 2 + b.readUInt16BE(i + 2);
      }
    }
  } catch (e) { /* unknown */ }
  return { w: null, h: null };
}

// The stage the Hub's run card shows while a run is going ("Reading Instagram"…).
async function setStage(s, stage) {
  if (!s || !s.run_id) return;
  s.details = Object.assign({}, s.details || {}, { stage, stage_at: new Date().toISOString() });
  writeState(s);
  try { await rest('PATCH', 'content_runs?id=eq.' + s.run_id, { details: s.details }, { Prefer: 'return=minimal' }); }
  catch (e) { console.error('(the run card\'s stage wasn\'t updated: ' + e.message + ')'); }
}

// ---- start ----
async function cmdStart() {
  const limit = opt('limit') ? Math.max(0, parseInt(opt('limit'), 10) || 0) : null;
  // "Run it" in the Hub: this many pitches, whatever the pool holds (the pool target is for the
  // weekly top-up).
  const asked = opt('players') ? Math.min(15, Math.max(1, parseInt(opt('players'), 10) || 0)) : null;
  const runOpt = opt('run');
  const runId = typeof runOpt === 'string' && /^[0-9a-f-]{36}$/i.test(runOpt) ? runOpt : null;
  if (runOpt && !runId) die('--run needs the run row\'s id.');
  const pulled = await sheetsFn('pull');
  const now = Date.now();
  const staleBefore = new Date(now - STALE_DAYS * 86400000).toISOString();
  // Unpicked for 4 weeks: archived (still searchable in the Hub, never deleted). A pitch pinned to
  // a date still to come stays.
  const today = londonDay();
  const stale = (await restAll('content_pitches', 'select=id,pinned_date,player&status=eq.available&created_at=lt.' + encodeURIComponent(staleBefore)))
    .filter(p => !(p.pinned_date && p.pinned_date >= today));
  for (const p of stale) {
    await rest('PATCH', 'content_pitches?id=eq.' + p.id, { status: 'archived', archived_at: new Date().toISOString(), updated_at: new Date().toISOString() }, { Prefer: 'return=minimal' });
    await rest('PATCH', 'content_post_ideas?pitch_id=eq.' + p.id, { status: 'Dropped', updated_at: new Date().toISOString() }, { Prefer: 'return=minimal' });
  }
  // Skipped sightings older than 4 weeks go to Archive, as before.
  const sightings = await restAll('content_sightings', 'select=id,status,spotted_on,created_at,archived&archived=eq.false');
  const oldSkipped = sightings.filter(s => s.status === 'Skipped' && (s.spotted_on ? s.spotted_on < staleBefore.slice(0, 10) : s.created_at < staleBefore));
  for (let i = 0; i < oldSkipped.length; i += 100) {
    await rest('PATCH', 'content_sightings?id=in.(' + oldSkipped.slice(i, i + 100).map(s => s.id).join(',') + ')', { archived: true, updated_at: new Date().toISOString() }, { Prefer: 'return=minimal' });
  }
  const available = await restAll('content_pitches', 'select=id,player,format,created_at,pinned_date&status=eq.available');
  let need = asked != null ? asked : Math.max(0, POOL_TARGET - available.length);
  if (limit != null) need = Math.min(need, limit);
  const stage = { stage: 'Reading the players and sources', stage_at: new Date().toISOString() };
  let run;
  if (runId) {
    // The GitHub job ("Run it") opened this row so the Hub could follow the run from the start.
    const had = (await rest('GET', 'content_runs?select=id,started_at,details,status&id=eq.' + runId))[0];
    if (!had) die('No run row ' + runId + '.');
    const details = Object.assign({}, had.details || {}, { archived_pitches: stale.length, archived_sightings: oldSkipped.length, sheet_pull: pulled }, stage);
    await rest('PATCH', 'content_runs?id=eq.' + runId, { status: 'running', limit_pitches: asked != null ? asked : limit, pool_before: available.length, rolled_over: available.length, details }, { Prefer: 'return=minimal' });
    run = { id: runId, started_at: had.started_at, details };
  } else {
    const details = Object.assign({ archived_pitches: stale.length, archived_sightings: oldSkipped.length, sheet_pull: pulled }, asked != null ? { players: asked } : {}, stage);
    run = (await rest('POST', 'content_runs', { status: 'running', limit_pitches: asked != null ? asked : limit, pool_before: available.length, rolled_over: available.length, details }, { Prefer: 'return=representation' }))[0];
  }
  writeState({ run_id: run.id, started_at: run.started_at || new Date().toISOString(), need, limit, players: asked, pool_before: available.length, serper_searches: 0, apify_usd: 0, apify_posts: 0, details: run.details || {} });
  runDir({ run_id: run.id });

  const players = await restAll('content_players', 'select=name,instagram,frequency,notes');
  const sources = await restAll('content_sources', 'select=name,type,url,notes');
  const recent = await restAll('content_sightings', 'select=id,player,what,spotted,link,status,priority,notes,archived&order=created_at.desc');
  const celebs = await restAll('content_celebrities', 'select=id,person,what,link');
  const weekday = new Date().toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'Europe/London' });
  const dom = Number(today.slice(8, 10));
  const pitchCount = {};
  available.forEach(p => { pitchCount[p.player] = (pitchCount[p.player] || 0) + 1; });
  const watch = players.filter(p => /watchlist/i.test(p.frequency || ''));
  const counts = {};
  recent.forEach(s => { counts[s.player] = (counts[s.player] || 0) + 1; });
  const summary = {
    run_id: run.id,
    pool_available: available.length,
    pitches_to_make: need,
    asked_for: asked != null ? asked + ' players, from the Hub\'s "Run it" (make that many, each a different player, however full the pool is)' : null,
    note: need === 0 ? 'The pool already has ' + available.length + ' available pitches: scrape nothing new this week and say so.' : null,
    first_wednesday_of_month: weekday === 'Wednesday' && dom <= 7,
    sheet_pull: pulled && pulled.ok ? 'Players and Sources read from the sheet' : 'Couldn\'t read the sheet (' + (pulled.code || pulled.status || pulled.message || 'not set up') + '): using the copy in Supabase',
    archived_this_run: { pitches: stale.length, sightings: oldSkipped.length },
    fit_accounts: sources.filter(s => /fit-?id/i.test(s.type || '')).map(s => ({ name: s.name, handle: igHandle(s.url) })),
    weekly_players: players.filter(p => /weekly/i.test(p.frequency || '')).map(p => ({ name: p.name, handle: igHandle(p.instagram), notes: p.notes })),
    monthly_players: players.filter(p => /monthly/i.test(p.frequency || '')).map(p => p.name),
    watchlist: watch.map(p => ({ name: p.name, sightings: counts[p.name] || 0 })),
    style_sites: sources.filter(s => /style site/i.test(s.type || '')).map(s => ({ name: s.name, url: s.url })),
    club_accounts: sources.filter(s => /^club|national/i.test(s.type || '')).map(s => ({ name: s.name, handle: igHandle(s.url), type: s.type })),
    pitches_in_pool_by_player: pitchCount,
  };
  // Memory for "seen again": every sighting so far (and celebrities), in a file to search.
  fs.writeFileSync(path.join(runDir({ run_id: run.id }), 'memory.json'), JSON.stringify({ sightings: recent, celebrities: celebs }, null, 1));
  summary.memory_file = path.join(BASE, run.id, 'memory.json');
  out(summary);
}

// ---- fetch: Instagram through Apify ----
async function apify(method, p, body) {
  const token = env('APIFY_TOKEN');
  if (!token) die('APIFY_TOKEN isn\'t set.');
  const res = await fetch('https://api.apify.com/v2/' + p + (p.includes('?') ? '&' : '?') + 'token=' + encodeURIComponent(token), {
    method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw new Error('Apify ' + p.split('?')[0] + ' ' + res.status + ': ' + (await res.text()).slice(0, 300));
  return res.json();
}
async function cmdFetch() {
  const s = needState();
  if (!s.need && !opt('force')) { out({ skipped: true, reason: 'The pool is full: nothing to scrape this week.' }); return; }
  const per = Math.max(1, parseInt(opt('per-account', '6'), 10) || 6);
  const clubs = Math.max(0, parseInt(opt('clubs', '0'), 10) || 0);
  const players = await restAll('content_players', 'select=name,instagram,frequency');
  const sources = await restAll('content_sources', 'select=name,type,url');
  const fit = sources.filter(x => /fit-?id/i.test(x.type || '')).map(x => igHandle(x.url)).filter(Boolean);
  const weekly = players.filter(p => /weekly/i.test(p.frequency || '')).map(p => igHandle(p.instagram)).filter(Boolean);
  const club = sources.filter(x => /^club/i.test(x.type || '')).map(x => igHandle(x.url)).filter(Boolean).slice(0, clubs);
  const extra = String(opt('accounts', '') || '').split(',').map(igHandle).filter(Boolean);
  const handles = [...new Set([...fit, ...weekly, ...club, ...extra])];
  if (!handles.length) die('No Instagram accounts to read: check Sources (fit-ID accounts) and Players (Weekly).');
  await setStage(s, 'Reading Instagram');
  // Fit-ID accounts post more: they get twice the per-account limit.
  const groups = [{ handles: fit, limit: per * 2 }, { handles: handles.filter(h => !fit.includes(h)), limit: per }].filter(g => g.handles.length);
  const dir = runDir(s);
  const seen = new Set((await restAll('content_seen_posts', 'select=short_code')).map(r => r.short_code));
  const posts = [];
  let usd = 0, charged = 0;
  if (opt('reuse')) {
    // Read the results this run already paid for again (reading a dataset costs nothing).
    if (!(s.apify_datasets || []).length) die('Nothing to reuse: this run has no Apify results yet.');
    for (const d of s.apify_datasets) posts.push(...await apify('GET', 'datasets/' + d + '/items?clean=true&format=json'));
  }
  for (const g of opt('reuse') ? [] : groups) {
    const input = { username: g.handles, resultsLimit: g.limit, onlyPostsNewerThan: '7 days', dataDetailLevel: 'detailedData', skipPinnedPosts: true };
    // Capped: a run can never cost more than this, whatever Instagram returns.
    const cap = Math.max(0.05, Math.round(g.handles.length * g.limit * PRICE_PER_POST * 1.3 * 100) / 100);
    const started = await apify('POST', 'acts/' + ACTOR + '/runs?maxTotalChargeUsd=' + cap, input);
    const id = started.data.id;
    let run = started.data;
    const t0 = Date.now();
    while (!['SUCCEEDED', 'FAILED', 'ABORTED', 'TIMED-OUT'].includes(run.status)) {
      if (Date.now() - t0 > 15 * 60000) throw new Error('Apify run ' + id + ' still running after 15 minutes');
      await new Promise(r => setTimeout(r, 5000));
      run = (await apify('GET', 'actor-runs/' + id)).data;
    }
    const items = await apify('GET', 'datasets/' + run.defaultDatasetId + '/items?clean=true&format=json');
    s.apify_datasets = (s.apify_datasets || []).concat([run.defaultDatasetId]);
    const n = (run.chargedEventCounts && (run.chargedEventCounts.post || 0)) || items.length;
    charged += n;
    usd += Math.max(Number(run.usageTotalUsd) || 0, n * PRICE_PER_POST);
    if (run.status !== 'SUCCEEDED') console.error('Apify run ended ' + run.status + ' (' + items.length + ' posts kept)');
    posts.push(...items);
  }
  s.apify_usd = Math.round(((s.apify_usd || 0) + usd) * 10000) / 10000;
  s.apify_posts = (s.apify_posts || 0) + charged;
  writeState(s);

  const kept = [];
  let images = 0;
  for (const p of posts) {
    const code = p.shortCode || p.code || (String(p.url || '').match(/\/(?:p|reel)\/([^/?#]+)/) || [])[1];
    if (!code || seen.has(code)) continue;
    if (p.error) continue;
    // Every slide: detailed data has images[] and childPosts[]; the first slide is displayUrl.
    // Each slide keeps its own tags: in a club's "arrivals" post that's the only way (never a face)
    // to know who is in which photo.
    const urls = [];
    const handles = list => (list || []).map(t => t && (t.username || t)).filter(h => typeof h === 'string');
    const add = (u, kind, tags) => { if (u && !urls.some(x => x.url === u)) urls.push({ url: u, kind, tags }); };
    if (Array.isArray(p.childPosts) && p.childPosts.length) p.childPosts.forEach(c => add(c.displayUrl || (c.images && c.images[0]), c.type === 'Video' ? 'video-cover' : 'photo', handles(c.taggedUsers)));
    else if (Array.isArray(p.images) && p.images.length) p.images.forEach(u => add(u, 'photo', null));
    else add(p.displayUrl, p.type === 'Video' ? 'video-cover' : 'photo', handles(p.taggedUsers));
    const tagged = new Set();
    const addTag = (t) => { const h = t && (t.username || t); if (h && typeof h === 'string') tagged.add(h); };
    (p.taggedUsers || []).forEach(addTag);
    (p.childPosts || []).forEach(c => (c.taggedUsers || []).forEach(addTag));
    (p.coauthorProducers || []).forEach(addTag);
    const files = [];
    for (let i = 0; i < urls.length; i++) {
      const f = path.join(dir, 'posts', code, String(i + 1).padStart(2, '0') + '.jpg');
      try {
        const info = await download(urls[i].url, f);
        files.push({ slide: i + 1, file: path.relative(dir, f), w: info.w, h: info.h, kind: urls[i].kind, tagged: urls[i].tags });
        images++;
      } catch (e) { files.push({ slide: i + 1, error: String(e.message || e) }); }
    }
    kept.push({
      short_code: code,
      url: p.url || 'https://www.instagram.com/p/' + code + '/',
      account: p.ownerUsername || null,
      account_name: p.ownerFullName || null,
      posted_at: p.timestamp || null,
      type: p.type || null,
      caption: p.caption || '',
      tagged: [...tagged],
      mentions: p.mentions || [],
      location: p.locationName || null,
      images: files,
    });
  }
  kept.sort((a, b) => String(b.posted_at).localeCompare(String(a.posted_at)));
  fs.writeFileSync(path.join(dir, 'posts.json'), JSON.stringify(kept, null, 1));
  await setStage(s, 'Looking at ' + images + ' photo' + (images === 1 ? '' : 's') + ' for designer pieces');
  const byAccount = {};
  kept.forEach(k => { byAccount[k.account] = (byAccount[k.account] || 0) + 1; });
  out({ accounts_read: handles.length, posts_returned: posts.length, new_posts: kept.length, already_seen: posts.length - kept.length, images_downloaded: images,
    posts_file: path.join(dir, 'posts.json'), photos_folder: dir, by_account: byAccount, apify_usd_so_far: s.apify_usd });
}

// ---- images: Google Images through Serper, fallback only ----
async function cmdImages() {
  const s = needState();
  await stageIdentify(s);
  const query = opt('query');
  if (!query || query === true) die('--query is required');
  const data = await serper('images', { q: query, gl: 'gb', hl: 'en', num: Math.min(20, parseInt(opt('num', '10'), 10) || 10) });
  const dir = path.join(runDir(s), 'google', crypto.createHash('sha1').update(query).digest('hex').slice(0, 10));
  const outList = [];
  let n = 0;
  for (const r of data.images || []) {
    const host = (() => { try { return new URL(r.link || r.imageUrl).hostname; } catch (e) { return ''; } })();
    const why = AGENCY_RE.test([r.source, r.domain, r.link, r.imageUrl, r.title].join(' ')) ? 'agency or stock source' : null;
    const short = Math.min(Number(r.imageWidth) || 0, Number(r.imageHeight) || 0);
    if (why) { outList.push({ title: r.title, page: r.link, refused: why }); continue; }
    if (short && short < 1080) { outList.push({ title: r.title, page: r.link, refused: 'too small (' + r.imageWidth + 'x' + r.imageHeight + ')' }); continue; }
    const f = path.join(dir, String(++n).padStart(2, '0') + '.jpg');
    try {
      const info = await download(r.imageUrl, f);
      const s2 = Math.min(info.w || 0, info.h || 0);
      if (s2 && s2 < 1080) { fs.unlinkSync(f); outList.push({ title: r.title, page: r.link, refused: 'too small once downloaded (' + info.w + 'x' + info.h + ')' }); continue; }
      outList.push({ file: path.relative(runDir(s), f), title: r.title, page: r.link, site: host, w: info.w, h: info.h });
    } catch (e) { outList.push({ title: r.title, page: r.link, refused: 'wouldn\'t download (' + e.message + ')' }); }
  }
  out({ query, results: outList, note: 'Look at each file: a watermark (even a small one) rules a photo out. Credit = the page it came from.' });
}

// ---- search: Google web results through Serper (product links, facts) ----
// The first search, picture search or page read after the photos: identifying the pieces.
async function stageIdentify(s) {
  if (s && s.details && /^(Reading|Looking)/.test(s.details.stage || '')) await setStage(s, 'Identifying and linking the pieces');
}
async function cmdSearch() {
  await stageIdentify(needState());
  const query = opt('query');
  if (!query || query === true) die('--query is required');
  const gl = opt('gl', 'gb') === 'fr' ? 'fr' : 'gb';
  const data = await serper('search', { q: query, gl, hl: gl === 'fr' ? 'fr' : 'en', num: Math.min(20, parseInt(opt('num', '10'), 10) || 10) });
  const pick = (r) => { const o = { title: r.title, link: r.link, snippet: r.snippet }; ['price', 'currency', 'priceRange', 'rating', 'date', 'attributes'].forEach(k => { if (r[k] != null) o[k] = r[k]; }); return o; };
  out({ query, gl, organic: (data.organic || []).map(pick), shopping: (data.shopping || []).slice(0, 5).map(pick) });
}

// ---- page: what a product page says about itself ----
async function cmdPage() {
  const url = opt('url');
  if (!url || url === true) die('--url is required');
  let res;
  try {
    res = await fetch(url, { redirect: 'follow', headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', 'Accept-Language': 'en-GB,en;q=0.9' } });
  } catch (e) { out({ url, error: 'couldn\'t load: ' + e.message }); return; }
  const html = await res.text();
  const meta = (p) => { const m = html.match(new RegExp('<meta[^>]+(?:property|name)=["\']' + p + '["\'][^>]*content=["\']([^"\']*)', 'i')) || html.match(new RegExp('<meta[^>]+content=["\']([^"\']*)["\'][^>]*(?:property|name)=["\']' + p + '["\']', 'i')); return m ? m[1] : null; };
  const products = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) return o.forEach(walk); const t = [].concat(o['@type'] || []); if (t.includes('Product') || t.includes('ProductGroup')) products.push(o); Object.values(o).forEach(walk); };
      walk(JSON.parse(m[1]));
    } catch (e) { /* bad JSON-LD */ }
  }
  const p = products[0] || {};
  const offers = [].concat(p.offers || []).flatMap(o => o && o.offers ? [].concat(o.offers) : [o]);
  out({ url, status: res.status, final_url: res.url, blocked: res.status === 403 || /captcha|just a moment|attention required|access denied/i.test(html.slice(0, 3000)),
    title: (html.match(/<title[^>]*>([^<]*)/i) || [])[1] || null, og_title: meta('og:title'), og_image: meta('og:image'), description: meta('og:description') || meta('description'),
    product: p.name ? { name: p.name, sku: p.sku || p.mpn || null, color: p.color || null, material: p.material || null, brand: p.brand && (p.brand.name || p.brand),
      prices: offers.map(o => o && ({ price: o.price || o.lowPrice, currency: o.priceCurrency, availability: o.availability })).filter(Boolean).slice(0, 4) } : null });
}

// ---- save: the run's pitches, sightings and items into Supabase ----
const PRIORITY = { high: 1, medium: 2, low: 3 };
function checkPitch(p, i) {
  const errs = [];
  if (!p.player || /not tagged/i.test(p.player)) errs.push('pitch ' + i + ': no named player (untagged photos can\'t be pitches)');
  if (!Array.isArray(p.photos) || !p.photos.length) errs.push('pitch ' + i + ': no photos');
  (p.photos || []).forEach((ph, j) => {
    if (!ph.file) errs.push('pitch ' + i + ' photo ' + j + ': no file');
    if (!ph.credit) errs.push('pitch ' + i + ' photo ' + j + ': no credit');
    if (ph.source_url && AGENCY_RE.test(ph.source_url)) errs.push('pitch ' + i + ' photo ' + j + ': agency/stock source');
  });
  const shown = (p.items || []).filter(it => !/needs photo/i.test(it.status || ''));
  if (!shown.length) errs.push('pitch ' + i + ': no identified items (every item "Needs photo")');
  (p.items || []).forEach((it, j) => {
    if (!it.brand || !it.name) errs.push('pitch ' + i + ' item ' + j + ': brand and name are needed');
    if (it.photo != null && !(p.photos || [])[it.photo]) errs.push('pitch ' + i + ' item ' + j + ': photo ' + it.photo + ' isn\'t one of the pitch\'s photos');
    ['url_uk', 'url_fr'].forEach(k => { if (it[k] && !/^https:\/\//.test(it[k])) errs.push('pitch ' + i + ' item ' + j + ': ' + k + ' isn\'t a link'); });
  });
  return errs;
}
async function cmdSave() {
  const s = needState();
  const file = opt('file');
  if (!file || file === true) die('--file is required');
  const dry = !!opt('dry-run');
  const data = JSON.parse(fs.readFileSync(file, 'utf8'));
  const dir = runDir(s);
  const pitches = data.pitches || [];
  const errs = pitches.flatMap(checkPitch);
  pitches.forEach((p, i) => (p.photos || []).forEach((ph, j) => { if (ph.file && !fs.existsSync(path.resolve(dir, ph.file))) errs.push('pitch ' + i + ' photo ' + j + ': ' + ph.file + ' not found in ' + dir); }));
  if (errs.length) { out({ saved: false, errors: errs }); process.exit(1); }
  if (s.need != null && pitches.length > s.need && !opt('allow-more')) die('This run may add ' + s.need + ' pitches, the file has ' + pitches.length + '.');
  if (dry) { out({ saved: false, dry_run: true, pitches: pitches.length, sightings: (data.sightings || []).length, celebrities: (data.celebrities || []).length, items: pitches.reduce((n, p) => n + (p.items || []).length, 0) }); return; }

  await setStage(s, 'Saving ' + pitches.length + ' pitch' + (pitches.length === 1 ? '' : 'es'));
  const nowIso = new Date().toISOString();
  const logged = sheetDate(londonDay());
  const maxSort = async (table) => { const r = await rest('GET', table + '?select=sort&order=sort.desc.nullslast&limit=1'); return (r[0] && r[0].sort) || 0; };
  let sSort = await maxSort('content_sightings'), iSort = await maxSort('content_items'), idSort = await maxSort('content_post_ideas'), cSort = await maxSort('content_celebrities');
  const made = [];
  for (const p of pitches) {
    const id = crypto.randomUUID();
    const photos = [];
    for (let j = 0; j < p.photos.length; j++) {
      const ph = p.photos[j];
      const buf = fs.readFileSync(path.resolve(dir, ph.file));
      const size = imageSize(buf);
      const type = buf[0] === 0x89 ? 'image/png' : (buf.slice(8, 12).toString() === 'WEBP' ? 'image/webp' : 'image/jpeg');
      const objectPath = 'pitches/' + id + '/' + (j + 1) + (type === 'image/png' ? '.png' : type === 'image/webp' ? '.webp' : '.jpg');
      await upload('content-photos', objectPath, buf, type);
      photos.push({ path: objectPath, credit: String(ph.credit).replace(/^📸\s*/, ''), platform: ph.platform || 'instagram', source_url: ph.source_url || null, w: size.w, h: size.h, natural: !!ph.natural });
    }
    const items = (p.items || []).map((it, n) => ({
      n: n + 1, brand: it.brand, name: it.name, kind: it.kind || null, label: it.label || null, detail: it.detail || null,
      status: it.status || 'Built', url_uk: it.url_uk || null, url_fr: it.url_fr || null, alt: it.alt || null,
      line: it.line || null, fact: it.fact || null, fact_source: it.fact_source || null, new_season: !!it.new_season,
      photo: it.photo != null ? it.photo : 0, focus: it.focus || null, zoom: it.zoom || null, similar: (it.similar || []).slice(0, 3),
    }));
    const row = {
      id, run_id: s.run_id, player: p.player, players: p.players && p.players.length ? p.players : [p.player],
      club: p.club || null, age: p.age != null ? Number(p.age) || null : null, format: p.format || 'Fit File', hook: p.hook || null,
      priority: PRIORITY[String(p.priority || 'medium').toLowerCase()] || 2, spotted_on: p.spotted_on || null,
      photos, items, cover: p.cover || {}, notes: p.notes || null, status: 'available', created_at: nowIso, updated_at: nowIso,
    };
    await rest('POST', 'content_pitches', row, { Prefer: 'return=minimal' });
    // The built items, one Items row each (the sheet's only place for links).
    const itemRows = items.map(it => ({
      player: p.player, item: [it.name, it.detail].filter(Boolean).join(', '), brand: it.brand,
      link: it.url_uk || it.url_fr || null, url_uk: it.url_uk, url_fr: it.url_fr, status: it.status,
      availability: /in store only/i.test(it.status) ? 'In store only' : /archive/i.test(it.status) ? 'Discontinued' : /can.?t link/i.test(it.status) ? 'Can\'t link' : /needs photo/i.test(it.status) ? 'Needs photo' : 'In stock',
      alt_item: it.alt && it.alt.name || null, alt_link: it.alt && (it.alt.url_uk || it.alt.url) || null,
      photo_credit: '📸 @' + photos[it.photo || 0].credit.replace(/^@/, ''), fact: it.fact, fact_source: it.fact_source,
      notes: it.fact_source ? 'Fact: ' + it.fact_source : null, pitch_id: id, sort: ++iSort,
    }));
    if (itemRows.length) await rest('POST', 'content_items', itemRows, { Prefer: 'return=minimal' });
    await rest('POST', 'content_post_ideas', {
      post: p.title || ((p.format || 'Fit File') + ': ' + p.player), type: p.format || 'Fit File', status: 'Idea',
      players_items: p.player + ': ' + items.filter(it => !/needs photo/i.test(it.status)).map(it => it.brand + ' ' + it.name).join(', '),
      hook: p.hook || null, photos: String(photos.length), notes: 'Pitch from the ' + logged + ' scout run', pitch_id: id, sort: ++idSort,
    }, { Prefer: 'return=minimal' });
    made.push({ id, player: p.player, items: items.length, photos: photos.length });
  }
  // Sightings (every designer item seen, whole-photo rule), linked to their pitch when built.
  const sRows = (data.sightings || []).map(x => ({
    build_it: x.pitch != null, spotted: x.spotted || (x.spotted_on ? sheetDate(x.spotted_on) : null), spotted_on: x.spotted_on || null,
    player: x.player, what: x.what, where_seen: x.where_seen || null, link: x.link || null, photo_credit: x.photo_credit || null,
    priority: x.priority || 'Medium', status: x.status || (x.pitch != null ? 'Built' : null), notes: x.notes || null, logged_on: logged,
    archived: false, pitch_id: x.pitch != null && made[x.pitch] ? made[x.pitch].id : null, sort: ++sSort,
  }));
  for (let i = 0; i < sRows.length; i += 200) await rest('POST', 'content_sightings', sRows.slice(i, i + 200), { Prefer: 'return=minimal' });
  const cRows = (data.celebrities || []).map(x => ({ spotted: x.spotted || null, person: x.person, who: x.who || null, what: x.what, where_seen: x.where_seen || null, link: x.link || null, photo_credit: x.photo_credit || null, notes: x.notes || null, logged_on: logged, sort: ++cSort }));
  if (cRows.length) await rest('POST', 'content_celebrities', cRows, { Prefer: 'return=minimal' });
  for (const a of data.seen_again || []) {
    if (!a.id) continue;
    const cur = (await rest('GET', 'content_sightings?select=notes,priority&id=eq.' + a.id))[0];
    if (!cur) continue;
    await rest('PATCH', 'content_sightings?id=eq.' + a.id, { notes: [cur.notes, a.note].filter(Boolean).join('. '), priority: a.priority || (cur.priority === 'Low' ? 'Medium' : 'High'), updated_at: nowIso }, { Prefer: 'return=minimal' });
  }
  const newPlayers = (data.new_players || []).filter(x => x.name);
  if (newPlayers.length) {
    const have = new Set((await restAll('content_players', 'select=name')).map(r => r.name));
    const add = newPlayers.filter(x => !have.has(x.name)).map(x => ({ name: x.name, instagram: x.instagram || null, frequency: 'Watchlist', notes: x.notes || 'Added by the scout', in_sheet: false, updated_at: nowIso }));
    if (add.length) await rest('POST', 'content_players', add, { Prefer: 'return=minimal' });
  }
  // Every post this run read counts as seen, pitched or not.
  let posts = [];
  try { posts = JSON.parse(fs.readFileSync(path.join(dir, 'posts.json'), 'utf8')); } catch (e) { posts = []; }
  const seenRows = posts.map(x => ({ short_code: x.short_code, account: x.account, posted_at: x.posted_at }));
  for (let i = 0; i < seenRows.length; i += 500) await rest('POST', 'content_seen_posts?on_conflict=short_code', seenRows.slice(i, i + 500), { Prefer: 'resolution=ignore-duplicates,return=minimal' });
  s.saved = (s.saved || 0) + made.length;
  s.need = Math.max(0, (s.need || 0) - made.length);
  writeState(s);
  out({ saved: true, pitches: made, sightings: sRows.length, celebrities: cRows.length, seen_again: (data.seen_again || []).length, new_watchlist_players: newPlayers.length, posts_marked_seen: seenRows.length });
}

// ---- finish ----
async function cmdFinish() {
  const s = needState();
  const sf = opt('summary-file');
  const summary = sf && sf !== true ? fs.readFileSync(sf, 'utf8').trim() : '';
  const added = await restAll('content_pitches', 'select=id,player&run_id=eq.' + s.run_id);
  const failed = !!opt('failed');
  const pushed = failed ? null : await sheetsFn('push');
  const details = Object.assign({}, s.details || {}, { stage: failed ? 'Failed' : 'Done', stage_at: new Date().toISOString(), apify_posts: s.apify_posts || 0, sheet_push: pushed && (pushed.ok ? pushed : { error: pushed.code || pushed.status || pushed.message || 'failed' }) });
  await rest('PATCH', 'content_runs?id=eq.' + s.run_id, {
    status: failed ? 'failed' : 'done', finished_at: new Date().toISOString(), pitches_added: added.length,
    players: new Set(added.map(a => a.player)).size, apify_usd: s.apify_usd || 0, serper_searches: s.serper_searches || 0,
    summary: summary || null, details,
  }, { Prefer: 'return=minimal' });
  try { fs.unlinkSync(stateFile); } catch (e) { /* gone */ }
  out({ run_id: s.run_id, status: failed ? 'failed' : 'done', pitches_added: added.length, apify_usd: s.apify_usd || 0, serper_searches: s.serper_searches || 0,
    sheet: pushed ? (pushed.ok ? 'Backlog sheet updated' : 'Backlog sheet NOT updated (' + (pushed.code || pushed.status || pushed.message) + ')') : 'not updated (run failed)' });
}

async function cmdStatus() {
  const runs = await rest('GET', 'content_runs?select=*&order=started_at.desc&limit=1');
  const pool = await restAll('content_pitches', 'select=id,status');
  const by = {};
  pool.forEach(p => { by[p.status] = (by[p.status] || 0) + 1; });
  out({ newest_run: runs[0] || null, pitches: by, in_progress: readState() });
}

// The Backlog sheet's setup check and first import. The import fills only tables that are still
// empty, so running it again after a real import changes nothing.
async function cmdSheet() {
  if (opt('import')) {
    const real = !!opt('real');
    const r = await sheetsFn('import', { dry_run: !real });
    out(Object.assign({ mode: real ? 'real import' : 'dry run (nothing written; add --real to import)' }, r));
    if (r.ok === false) process.exit(1);
    return;
  }
  let res;
  try { res = await fetch(sbBase() + '/functions/v1/content-sheets', { headers: sbHeaders() }); }
  catch (e) { die('Couldn’t reach Supabase: ' + (e.message || e)); }
  const data = await res.json().catch(() => ({}));
  if (res.status === 404) die('content-sheets isn’t deployed (see CLAUDE.md, "Content", setup step 3).');
  if (res.status === 401) die('Supabase refused it (401): turn off "Verify JWT" for content-sheets.');
  out(Object.assign({ http: res.status }, data,
    data.google === false ? { fix: 'Add the GOOGLE_SERVICE_ACCOUNT secret in Supabase.' } : {},
    data.sheet === false ? { fix_sheet: 'Add the BACKLOG_SHEET_ID secret in Supabase.' } : {}));
}

const cmds = { start: cmdStart, fetch: cmdFetch, images: cmdImages, search: cmdSearch, page: cmdPage, save: cmdSave, finish: cmdFinish, status: cmdStatus, sheet: cmdSheet };
if (!cmds[cmd]) die('Usage: node scripts/content/scout.mjs start|fetch|images|search|page|save|finish|status|sheet (see the top of this file)');
cmds[cmd]().catch(e => { console.error(String(e && e.stack || e)); process.exit(1); });
