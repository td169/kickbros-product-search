// content-sheets: keeps the KickBros Backlog Google Sheet in step with the Hub (Content).
//
// The Hub (Supabase) is the source of truth. This function mirrors it ONE WAY to the sheet's
// Sightings, Archive, Items, Post Ideas and Celebrities tabs ("push"), and reads the two tabs we
// still edit in the sheet, Players and Sources, back into Supabase ("pull"). Start Here and Weekly
// Runs (formulas) are never touched, nor is Players' "Sightings so far" column (an ARRAYFORMULA).
// Before a tab is overwritten, what it held is saved to content_sheet_snapshots (newest 20 kept).
//
// The Google key must never reach the browser (this repo and the page are public), so it lives
// here as a Supabase function secret, with the sheet's ID:
//   GOOGLE_SERVICE_ACCOUNT  the service account's whole JSON key file
//   BACKLOG_SHEET_ID        the sheet's ID (the long part of its link, between /d/ and /edit)
// Supabase gives every function SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY by itself.
//
// Called with the Supabase anon key (apikey/Authorization), like the app's other functions:
//   GET                                   { fn, version, google, sheet }   checks nothing remote
//   POST { action: "pull" }               Players + Sources → content_players / content_sources
//   POST { action: "push" }               the five tabs ← Supabase; new Watchlist players appended
//   POST { action: "import", dry_run }    first import: every tab → Supabase. dry_run: counts only.
//                                         A real import fills only tables that are still empty.
// Errors: 503 { code: "no_keys" }, 502 { code: "google_failed", message },
//         500 { code: "db_failed", message }, 400 { code: "bad_request" }.
//
// Nothing is logged. The key is only ever used to sign the token request to Google.

const VERSION = 1;
const TOKEN_URL = "https://oauth2.googleapis.com/token";
const SHEETS = "https://sheets.googleapis.com/v4/spreadsheets/";
const SCOPE = "https://www.googleapis.com/auth/spreadsheets";
const TIMEOUT_MS = 25_000;
const KEEP_SNAPSHOTS = 20;

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Max-Age": "3600",
};
function reply(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
}

// deno-lint-ignore no-explicit-any
const D = (globalThis as any).Deno;
function env(name: string): string {
  try {
    if (D && D.env) return (D.env.get(name) || "").trim();
    // deno-lint-ignore no-explicit-any
    const P = (globalThis as any).process;
    return ((P && P.env && P.env[name]) || "").trim();
  } catch {
    return "";
  }
}

class Fail extends Error {
  status: number;
  code: string;
  constructor(status: number, code: string, message: string) { super(message); this.status = status; this.code = code; }
}

async function timed(url: string, init: RequestInit): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), TIMEOUT_MS);
  try { return await fetch(url, { ...init, signal: ctl.signal }); }
  finally { clearTimeout(t); }
}

// ---- Google: a service-account token (JWT signed RS256), cached until 5 minutes before expiry ----
let cachedToken: { token: string; until: number; email: string } | null = null;
function b64url(bytes: Uint8Array): string {
  let s = "";
  bytes.forEach(b => { s += String.fromCharCode(b); });
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const enc = (s: string) => new TextEncoder().encode(s);
async function googleToken(): Promise<string> {
  let sa: { client_email?: string; private_key?: string };
  try { sa = JSON.parse(env("GOOGLE_SERVICE_ACCOUNT")); } catch { throw new Fail(503, "no_keys", "GOOGLE_SERVICE_ACCOUNT isn't the service account's JSON key"); }
  if (!sa.client_email || !sa.private_key) throw new Fail(503, "no_keys", "GOOGLE_SERVICE_ACCOUNT has no client_email/private_key");
  if (cachedToken && cachedToken.email === sa.client_email && Date.now() < cachedToken.until) return cachedToken.token;
  const pem = sa.private_key.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const head = b64url(enc(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const claim = b64url(enc(JSON.stringify({ iss: sa.client_email, scope: SCOPE, aud: TOKEN_URL, iat: now, exp: now + 3600 })));
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc(head + "." + claim)));
  const res = await timed(TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=" + encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer") + "&assertion=" + head + "." + claim + "." + b64url(sig),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.access_token) throw new Fail(502, "google_failed", "Google refused the service account (" + res.status + ")");
  cachedToken = { token: data.access_token, until: Date.now() + ((Number(data.expires_in) || 3600) - 300) * 1000, email: sa.client_email };
  return data.access_token;
}
async function sheets(path: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
  const id = env("BACKLOG_SHEET_ID");
  const token = await googleToken();
  const res = await timed(SHEETS + encodeURIComponent(id) + path, {
    ...init,
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json", ...(init.headers || {}) },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = (data && data.error && data.error.message) || "";
    const hint = res.status === 403 ? " (is the sheet shared with the service account as Editor?)" : res.status === 404 ? " (check BACKLOG_SHEET_ID)" : "";
    throw new Fail(502, "google_failed", "Google Sheets answered " + res.status + hint + (msg ? ": " + String(msg).slice(0, 200) : ""));
  }
  return data;
}
const q = (tab: string) => "'" + tab.replace(/'/g, "''") + "'";
async function readTabs(tabs: string[]): Promise<Record<string, string[][]>> {
  const qs = tabs.map(t => "ranges=" + encodeURIComponent(q(t))).join("&");
  const data = await sheets("/values:batchGet?" + qs + "&valueRenderOption=FORMATTED_VALUE&majorDimension=ROWS");
  const out: Record<string, string[][]> = {};
  // deno-lint-ignore no-explicit-any
  ((data.valueRanges as any[]) || []).forEach((vr, i) => { out[tabs[i]] = (vr.values || []).map((r: unknown[]) => r.map(v => (v == null ? "" : String(v)))); });
  return out;
}

// ---- Supabase (PostgREST, service role) ----
function dbHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const key = env("SUPABASE_SERVICE_ROLE_KEY");
  const h: Record<string, string> = { apikey: key, "Content-Type": "application/json", ...extra };
  if (key.startsWith("eyJ")) h.Authorization = "Bearer " + key;
  return h;
}
async function db(method: string, path: string, body?: unknown, extra: Record<string, string> = {}): Promise<unknown> {
  const res = await timed(env("SUPABASE_URL").replace(/\/+$/, "") + "/rest/v1/" + path, {
    method, headers: dbHeaders(extra), body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Fail(500, "db_failed", path.split("?")[0] + ": " + res.status + " " + text.slice(0, 200));
  return text ? JSON.parse(text) : null;
}
// deno-lint-ignore no-explicit-any
async function dbAll(table: string, query: string): Promise<any[]> {
  // deno-lint-ignore no-explicit-any
  const out: any[] = [];
  for (let off = 0; ; off += 1000) {
    // deno-lint-ignore no-explicit-any
    const rows = (await db("GET", table + "?" + query + "&limit=1000&offset=" + off)) as any[];
    out.push(...rows);
    if (rows.length < 1000) return out;
  }
}

// ---- the tabs: each sheet header is matched to a column by its words, so a renamed or moved
// header still lines up. A header nobody recognises is left exactly as it is.
type Col = [string, RegExp];
const SIGHTING_COLS: Col[] = [
  ["build_it", /^build it/], ["spotted", /^spotted/], ["player", /^player/], ["what", /^what we saw/],
  ["where_seen", /^where seen/], ["link", /^link/], ["photo_credit", /^photo credit/], ["priority", /^priority/],
  ["status", /^status/], ["used_in_post", /^used in post/], ["notes", /^notes/], ["logged_on", /^logged on/],
];
const TABS: Record<string, { table: string; cols: Col[]; where: string }> = {
  "Sightings": { table: "content_sightings", cols: SIGHTING_COLS, where: "archived=eq.false" },
  "Archive": { table: "content_sightings", cols: SIGHTING_COLS, where: "archived=eq.true" },
  "Items": {
    table: "content_items", where: "", cols: [
      ["player", /^player/], ["item", /^item/], ["brand", /^brand/], ["link", /^exact link/], ["uk_price", /^uk price/],
      ["availability", /^can you buy/], ["alt_item", /^alternative(?! link)/], ["alt_link", /^alternative link/],
      ["alt_price", /^alt price/], ["our_price", /^our price/], ["used_in_post", /^used in post/],
      ["photo_credit", /^photo credit/], ["notes", /^notes/],
    ],
  },
  "Post Ideas": {
    table: "content_post_ideas", where: "", cols: [
      ["post", /^post/], ["type", /^type/], ["status", /^status/], ["players_items", /^players and items/],
      ["hook", /^hook/], ["photos", /^photos/], ["notes", /^notes/],
    ],
  },
  "Celebrities": {
    table: "content_celebrities", where: "", cols: [
      ["spotted", /^spotted/], ["person", /^person/], ["who", /^who they are/], ["what", /^what we saw/],
      ["where_seen", /^where seen/], ["link", /^link/], ["photo_credit", /^photo credit/], ["notes", /^notes/],
      ["logged_on", /^logged on/],
    ],
  },
};
const PLAYER_COLS: Col[] = [["name", /^player/], ["instagram", /^instagram/], ["frequency", /^how often/], ["notes", /^notes/], ["sightings_count", /^sightings so far/]];
const SOURCE_COLS: Col[] = [["name", /^source/], ["type", /^type/], ["url", /^instagram|^website|^link/], ["notes", /^notes/]];
const norm = (h: string) => String(h || "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
function mapHeader(header: string[], cols: Col[]): (string | null)[] {
  const used = new Set<string>();
  return header.map(h => {
    const n = norm(h);
    const hit = cols.find(([k, re]) => !used.has(k) && re.test(n));
    if (!hit) return null;
    used.add(hit[0]);
    return hit[0];
  });
}
const colLetter = (i: number) => { let s = ""; i++; while (i > 0) { const m = (i - 1) % 26; s = String.fromCharCode(65 + m) + s; i = Math.floor((i - 1) / 26); } return s; };
const truthy = (v: string) => /^(true|yes|1|x|✓|✔)$/i.test(String(v || "").trim());
const MONTHS: Record<string, number> = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function parseDay(s: string): string | null {
  const m = String(s || "").trim().match(/^(\d{1,2})\s+([A-Za-z]{3})[a-z]*\.?\s+(\d{4})$/);
  if (!m || !MONTHS[m[2].toLowerCase()]) return null;
  return m[3] + "-" + String(MONTHS[m[2].toLowerCase()]).padStart(2, "0") + "-" + m[1].padStart(2, "0");
}
// deno-lint-ignore no-explicit-any
function cell(row: any, key: string): string | boolean {
  const v = row[key];
  if (key === "build_it") return !!v;
  return v == null ? "" : String(v);
}
// deno-lint-ignore no-explicit-any
function rowsFromSheet(values: string[][], cols: Col[]): any[] {
  if (!values.length) return [];
  const keys = mapHeader(values[0], cols);
  // deno-lint-ignore no-explicit-any
  const out: any[] = [];
  values.slice(1).forEach((r, i) => {
    // deno-lint-ignore no-explicit-any
    const o: any = { sort: i + 1 };
    let any = false;
    keys.forEach((k, j) => {
      if (!k) return;
      const v = r[j] == null ? "" : String(r[j]);
      if (k === "build_it") { o[k] = truthy(v); return; }
      o[k] = v.trim() === "" ? null : v;
      if (o[k] != null) any = true;
    });
    if (any) out.push(o);
  });
  return out;
}

// ---- pull: Players and Sources (the sheet is where we edit them) ----
async function pull() {
  const tabs = await readTabs(["Players", "Sources"]);
  const players = rowsFromSheet(tabs["Players"] || [], PLAYER_COLS).filter(p => p.name);
  const sources = rowsFromSheet(tabs["Sources"] || [], SOURCE_COLS).filter(s => s.name);
  const now = new Date().toISOString();
  const seenP = new Set<string>(), seenS = new Set<string>();
  const P = players.filter(p => !seenP.has(p.name) && seenP.add(p.name)).map(p => ({
    name: p.name, instagram: p.instagram || null, frequency: p.frequency || null, notes: p.notes || null,
    sightings_count: p.sightings_count || null, in_sheet: true, sheet_row: p.sort + 1, updated_at: now,
  }));
  const S = sources.filter(s => !seenS.has(s.name) && seenS.add(s.name)).map(s => ({
    name: s.name, type: s.type || null, url: s.url || null, notes: s.notes || null, sheet_row: s.sort + 1, updated_at: now,
  }));
  const up = { Prefer: "resolution=merge-duplicates,return=minimal" };
  if (P.length) await db("POST", "content_players?on_conflict=name", P, up);
  if (S.length) await db("POST", "content_sources?on_conflict=name", S, up);
  // Removed from the sheet = removed here (a Watchlist player the scout added and the sheet
  // hasn't had yet stays).
  const haveP = (await dbAll("content_players", "select=name,in_sheet")) as { name: string; in_sheet: boolean }[];
  const goneP = haveP.filter(p => p.in_sheet && !seenP.has(p.name)).map(p => p.name);
  const haveS = (await dbAll("content_sources", "select=name")) as { name: string }[];
  const goneS = haveS.filter(s => !seenS.has(s.name)).map(s => s.name);
  const inList = (names: string[]) => "(" + names.map(n => '"' + n.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"').join(",") + ")";
  if (goneP.length) await db("DELETE", "content_players?name=in." + encodeURIComponent(inList(goneP)));
  if (goneS.length) await db("DELETE", "content_sources?name=in." + encodeURIComponent(inList(goneS)));
  return { players: P.length, sources: S.length, removed_players: goneP.length, removed_sources: goneS.length };
}

// ---- push: Supabase → the five tabs, plus new Watchlist players appended to Players ----
async function gridSizes(): Promise<Record<string, { sheetId: number; rows: number; cols: number }>> {
  const meta = await sheets("?fields=" + encodeURIComponent("sheets.properties(sheetId,title,gridProperties)"));
  const out: Record<string, { sheetId: number; rows: number; cols: number }> = {};
  // deno-lint-ignore no-explicit-any
  ((meta.sheets as any[]) || []).forEach(s => {
    const p = s.properties || {};
    out[p.title] = { sheetId: p.sheetId, rows: (p.gridProperties || {}).rowCount || 1000, cols: (p.gridProperties || {}).columnCount || 26 };
  });
  return out;
}
async function push() {
  const names = Object.keys(TABS);
  const grids = await gridSizes();
  const missing = names.concat(["Players"]).filter(n => !grids[n]);
  if (missing.length) throw new Fail(502, "google_failed", "The sheet has no tab called " + missing.join(", "));
  const current = await readTabs(names.concat(["Players"]));
  const writes: { range: string; values: (string | boolean)[][] }[] = [];
  const clears: string[] = [];
  const grow: { sheetId: number; length: number }[] = [];
  const counts: Record<string, number> = {};
  for (const tab of names) {
    const def = TABS[tab];
    const values = current[tab] || [];
    const header = values[0] || [];
    const keys = mapHeader(header, def.cols);
    if (!keys.some(Boolean)) throw new Fail(502, "google_failed", "Couldn't read the column headings on " + tab);
    const rows = await dbAll(def.table, "select=*" + (def.where ? "&" + def.where : "") + "&order=sort.asc.nullslast,created_at.asc");
    counts[tab] = rows.length;
    // Saved first, so an overwrite can always be undone by hand.
    await db("POST", "content_sheet_snapshots", { tab, rows: values }, { Prefer: "return=minimal" });
    const need = rows.length + 1;
    if (need > grids[tab].rows) grow.push({ sheetId: grids[tab].sheetId, length: need - grids[tab].rows + 50 });
    // Each recognised column is written on its own, so a column we don't know keeps its cells.
    keys.forEach((k, j) => {
      if (!k) return;
      const L = colLetter(j);
      if (rows.length) writes.push({ range: q(tab) + "!" + L + "2:" + L + (rows.length + 1), values: rows.map(r => [cell(r, k)]) });
      // Below the data: text is cleared; tick boxes go back to unticked, only on rows that hold
      // something now (so no tick boxes appear where the sheet had none).
      if (k === "build_it") {
        if (values.length > rows.length + 1) writes.push({ range: q(tab) + "!" + L + (rows.length + 2) + ":" + L + values.length, values: Array.from({ length: values.length - rows.length - 1 }, () => [false]) });
      } else {
        const lastUsed = Math.max(values.length, grids[tab].rows);
        if (lastUsed > rows.length + 1) clears.push(q(tab) + "!" + L + (rows.length + 2) + ":" + L + lastUsed);
      }
    });
  }
  // New Watchlist players the scout added: appended under the last player, columns A-D only
  // (E is the sheet's own count formula).
  const pending = (await dbAll("content_players", "select=*&in_sheet=eq.false&order=updated_at.asc")) as { name: string; instagram: string; frequency: string; notes: string }[];
  const pv = current["Players"] || [];
  const pkeys = mapHeader(pv[0] || [], PLAYER_COLS);
  const nameCol = pkeys.indexOf("name");
  const inSheet = new Set(pv.slice(1).map(r => String(r[nameCol] || "").trim()).filter(Boolean));
  const toAdd = pending.filter(p => !inSheet.has(p.name));
  if (toAdd.length && nameCol >= 0) {
    let last = pv.length;
    while (last > 1 && !String((pv[last - 1] || [])[nameCol] || "").trim()) last--;
    const start = last + 1;
    if (start + toAdd.length - 1 > grids["Players"].rows) grow.push({ sheetId: grids["Players"].sheetId, length: toAdd.length + 50 });
    pkeys.forEach((k, j) => {
      if (!k || k === "sightings_count") return;
      const L = colLetter(j);
      // deno-lint-ignore no-explicit-any
      writes.push({ range: q("Players") + "!" + L + start + ":" + L + (start + toAdd.length - 1), values: toAdd.map(p => [String((p as any)[k] || "")]) });
    });
  }
  if (grow.length) await sheets(":batchUpdate", { method: "POST", body: JSON.stringify({ requests: grow.map(g => ({ appendDimension: { sheetId: g.sheetId, dimension: "ROWS", length: g.length } })) }) });
  if (clears.length) await sheets("/values:batchClear", { method: "POST", body: JSON.stringify({ ranges: clears }) });
  if (writes.length) await sheets("/values:batchUpdate", { method: "POST", body: JSON.stringify({ valueInputOption: "RAW", data: writes }) });
  if (pending.length) {
    const names2 = pending.map(p => p.name);
    await db("PATCH", "content_players?name=in." + encodeURIComponent("(" + names2.map(n => '"' + n.replace(/"/g, '\\"') + '"').join(",") + ")"), { in_sheet: true }, { Prefer: "return=minimal" });
  }
  // Only the newest snapshots per tab are kept.
  for (const tab of names) {
    const snaps = (await db("GET", "content_sheet_snapshots?select=id&tab=eq." + encodeURIComponent(tab) + "&order=taken_at.desc,id.desc&offset=" + KEEP_SNAPSHOTS + "&limit=500")) as { id: number }[];
    if (snaps.length) await db("DELETE", "content_sheet_snapshots?id=in.(" + snaps.map(s => s.id).join(",") + ")");
  }
  return { tabs: counts, players_added: toAdd.length };
}

// ---- import: the sheet → Supabase, once. Dry run first. ----
async function importAll(dryRun: boolean) {
  const tabs = await readTabs(["Sightings", "Archive", "Items", "Post Ideas", "Celebrities", "Players", "Sources"]);
  const sightings = rowsFromSheet(tabs["Sightings"] || [], SIGHTING_COLS).filter(r => r.player || r.what);
  const archive = rowsFromSheet(tabs["Archive"] || [], SIGHTING_COLS).filter(r => r.player || r.what);
  const items = rowsFromSheet(tabs["Items"] || [], TABS["Items"].cols).filter(r => r.item || r.player);
  const ideas = rowsFromSheet(tabs["Post Ideas"] || [], TABS["Post Ideas"].cols).filter(r => r.post);
  const celebs = rowsFromSheet(tabs["Celebrities"] || [], TABS["Celebrities"].cols).filter(r => r.person || r.what);
  const players = rowsFromSheet(tabs["Players"] || [], PLAYER_COLS).filter(r => r.name);
  const sources = rowsFromSheet(tabs["Sources"] || [], SOURCE_COLS).filter(r => r.name);
  const count = async (table: string) => ((await db("GET", table + "?select=id&limit=1")) as unknown[]).length;
  const already = {
    content_sightings: await count("content_sightings"), content_items: await count("content_items"),
    content_post_ideas: await count("content_post_ideas"), content_celebrities: await count("content_celebrities"),
  };
  const plan = {
    sightings: sightings.length, archive: archive.length, items: items.length, post_ideas: ideas.length,
    celebrities: celebs.length, players: players.length, sources: sources.length,
    weekly_players: players.filter(p => /weekly/i.test(p.frequency || "")).length,
    // A table that already has rows isn't imported into again (no duplicates).
    skipped_tables: Object.keys(already).filter(k => already[k as keyof typeof already] > 0),
  };
  if (dryRun) return { dry_run: true, ...plan };
  const ins = async (table: string, rows: unknown[]) => {
    for (let i = 0; i < rows.length; i += 500) await db("POST", table, rows.slice(i, i + 500), { Prefer: "return=minimal" });
  };
  // deno-lint-ignore no-explicit-any
  const sight = (r: any, archived: boolean) => ({ ...r, archived, spotted_on: parseDay(r.spotted) });
  if (!already.content_sightings) await ins("content_sightings", sightings.map(r => sight(r, false)).concat(archive.map(r => sight(r, true))));
  if (!already.content_items) await ins("content_items", items);
  if (!already.content_post_ideas) await ins("content_post_ideas", ideas);
  if (!already.content_celebrities) await ins("content_celebrities", celebs);
  const pulled = await pull();
  return { dry_run: false, ...plan, ...pulled };
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  const google = !!env("GOOGLE_SERVICE_ACCOUNT"), sheet = !!env("BACKLOG_SHEET_ID");
  if (req.method === "GET") return reply(200, { fn: "content-sheets", version: VERSION, google, sheet });
  if (req.method !== "POST") return reply(405, { code: "bad_request" });
  // deno-lint-ignore no-explicit-any
  let body: any = {};
  try { body = await req.json(); } catch { return reply(400, { code: "bad_request" }); }
  if (!google || !sheet) return reply(503, { code: "no_keys", google, sheet });
  if (!env("SUPABASE_URL") || !env("SUPABASE_SERVICE_ROLE_KEY")) return reply(503, { code: "no_keys", message: "no Supabase service key in the function" });
  try {
    if (body.action === "pull") return reply(200, { ok: true, ...(await pull()) });
    if (body.action === "push") return reply(200, { ok: true, ...(await push()) });
    if (body.action === "import") return reply(200, { ok: true, ...(await importAll(body.dry_run !== false)) });
    return reply(400, { code: "bad_request" });
  } catch (e) {
    if (e instanceof Fail) return reply(e.status, { code: e.code, message: e.message });
    const msg = e && (e as Error).name === "AbortError" ? "timed out" : String((e as Error) && (e as Error).message || e).slice(0, 200);
    return reply(502, { code: "google_failed", message: msg });
  }
}

if (D && typeof D.serve === "function") D.serve(handle);
