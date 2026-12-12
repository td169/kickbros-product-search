// lens-proxy (v3): relays the KICKBROS app's Serper searches, so they still work on networks
// that block google.serper.dev, and (v3) reads WhatsApp group names for the Marketplace's links.
//
// Why: O2 (and EU roaming, which O2 routes through the UK) rewrites the address of every name
// starting with "google." to Google's SafeSearch server, so the phone can't reach
// google.serper.dev at all on mobile data. This function's own connection isn't O2's.
//
// The browser POSTs { endpoint, ...fields } here with the user's own Serper key in the
// `x-serper-key` header. endpoint is "lens" (the default, so the v1 app still works),
// "search", "shopping" or "images". Only the fields those endpoints take are passed on to
// https://google.serper.dev/<endpoint>, and Serper's status and body come back unchanged,
// with CORS headers so the page can read them. A GET answers { relay, version }, so the app
// can tell this version from v1 (which answered a GET with 405).
//
// v3: POST { endpoint: "wa-invite", codes: [...] } (no Serper key needed) reads each
// https://chat.whatsapp.com/<code> page, which a browser can't (no CORS), and answers
// { names: { <code>: "Group name" | "" | null } }: the page's og:title, "" when the invite no
// longer works (WhatsApp shows an empty title), null when the page couldn't be read. At most 25
// codes a call; nothing about them is stored or logged.
//
// The Serper key is never stored, logged or echoed back. Nothing else is logged either.
// Deploy steps are in CLAUDE.md under "Search by image" → "Lens relay", and in the app's
// Settings → "Searching on mobile data".

const SERPER = "https://google.serper.dev/";
const VERSION = 3;
const WA_CODE = /^[A-Za-z0-9]{10,40}$/;
const WA_MAX = 25;
const ENDPOINTS = ["lens", "search", "shopping", "images"];
const TIMEOUT_MS = 45_000;

const CORS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-serper-key",
  "Access-Control-Max-Age": "3600",
};

function reply(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS, "Content-Type": "application/json" },
  });
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method === "GET") return reply(200, { relay: "serper", version: VERSION, endpoints: ENDPOINTS });
  if (req.method !== "POST") return reply(405, { message: "Use POST." });

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return reply(400, { message: "Body must be JSON." });
  }
  if (body.endpoint === "wa-invite") return waInvites(body.codes);

  const key = req.headers.get("x-serper-key") || "";
  if (!key.trim()) return reply(400, { message: "Missing x-serper-key header." });
  const endpoint = body.endpoint == null ? "lens" : String(body.endpoint);
  if (!ENDPOINTS.includes(endpoint)) return reply(400, { message: "endpoint must be one of " + ENDPOINTS.join(", ") + "." });

  // Only the fields Serper takes for that endpoint are passed on.
  const payload: Record<string, string | number> = {};
  if (endpoint === "lens") {
    const url = typeof body.url === "string" ? body.url : "";
    if (!/^https:\/\/\S+$/i.test(url)) return reply(400, { message: "url must be an https image link." });
    payload.url = url;
  } else {
    const q = typeof body.q === "string" ? body.q.trim() : "";
    if (!q || q.length > 2048) return reply(400, { message: "q must be a search of 1 to 2048 characters." });
    payload.q = q;
    const num = Number(body.num);
    if (Number.isInteger(num) && num >= 1 && num <= 100) payload.num = num;
  }
  for (const k of ["gl", "hl", "location"]) {
    const v = body[k];
    if (typeof v === "string" && v.trim() && v.length <= 64) payload[k] = v.trim();
  }

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(SERPER + endpoint, {
      method: "POST",
      headers: { "X-API-KEY": key, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: ctrl.signal,
    });
    const text = await res.text();
    return new Response(text, {
      status: res.status,
      headers: { ...CORS, "Content-Type": res.headers.get("content-type") || "application/json" },
    });
  } catch (e) {
    const aborted = e instanceof Error && e.name === "AbortError";
    return reply(502, { message: aborted ? "Serper took too long to answer." : "Couldn't reach Serper." });
  } finally {
    clearTimeout(timer);
  }
}

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
    const l = e.toLowerCase();
    if (l[0] === "#") {
      const n = l[1] === "x" ? parseInt(l.slice(2), 16) : parseInt(l.slice(1), 10);
      try { return String.fromCodePoint(n); } catch { return m; }
    }
    return ({ amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " } as Record<string, string>)[l];
  });
}

async function waName(code: string): Promise<string | null> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);
  try {
    const res = await fetch("https://chat.whatsapp.com/" + code, {
      headers: { "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", "Accept-Language": "en-GB,en;q=0.8" },
      signal: ctrl.signal,
    });
    if (!res.ok) return null;
    const m = (await res.text()).match(/<meta\s+property="og:title"\s+content="([^"]*)"/i);
    return m ? decodeEntities(m[1]).replace(/\s+/g, " ").trim() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function waInvites(codesIn: unknown): Promise<Response> {
  const codes = Array.isArray(codesIn) ? [...new Set(codesIn.map(String))].filter((c) => WA_CODE.test(c)) : [];
  if (!codes.length || codes.length > WA_MAX) return reply(400, { message: "codes must be 1 to " + WA_MAX + " invite codes." });
  const names: Record<string, string | null> = {};
  for (let i = 0; i < codes.length; i += 5) {
    const part = codes.slice(i, i + 5);
    const got = await Promise.all(part.map(waName));
    part.forEach((c, j) => { names[c] = got[j]; });
  }
  return reply(200, { names });
}

// deno-lint-ignore no-explicit-any
const D = (globalThis as any).Deno;
if (D && typeof D.serve === "function") D.serve(handle);
