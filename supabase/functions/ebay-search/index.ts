// ebay-search: the KICKBROS app's eBay UK search, for the market price "Suggest" button.
//
// eBay's Browse API needs an application token made from the app's Client ID and Client Secret,
// and the secret must never reach the browser (this repo and the page are public). So this
// function holds both as Supabase function secrets, gets the token itself (client credentials,
// cached in memory until 5 minutes before it expires; eBay's tokens last 7200s), calls Browse
// item_summary/search on eBay UK, and sends back only the fields the app shows, with CORS.
//
// Secrets (Supabase dashboard → Edge Functions → Secrets):
//   EBAY_CLIENT_ID      the production keyset's "App ID (Client ID)"
//   EBAY_CLIENT_SECRET  the production keyset's "Cert ID (Client Secret)"
//
// POST { q, category } (category "fashion" or "jewellery", optional) with the Supabase anon key
// as apikey/Authorization, like the lens-proxy relay. Answers:
//   200 { items: [...], total, category }   items are Buy It Now listings located in the UK
//   503 { code: "no_keys" }      the two secrets aren't set
//   502 { code: "bad_keys" }     eBay refused the keys
//   502 { code: "ebay_failed" }  eBay didn't answer, or answered with an error
// A GET answers { fn, version, keys } (keys = whether both secrets are set), calls nothing.
//
// Confirmed against eBay's docs (2026-12-04): token endpoint, the
// https://api.ebay.com/oauth/api_scope scope, X-EBAY-C-MARKETPLACE-ID: EBAY_GB, one category id
// per request, limit up to 200, filter=itemLocationCountry:GB, and the ItemSummary fields used
// below. The buyingOptions filter "won't work" with a top-level category id (docs), so Buy It
// Now is enforced here from each item's own buyingOptions instead. Not seen in a live response
// yet: the category ids (11450 Clothes, Shoes & Accessories; 281 Jewellery & Watches).
//
// Nothing is logged. The secret is only ever sent to eBay's token endpoint.

const TOKEN_URL = "https://api.ebay.com/identity/v1/oauth2/token";
const SEARCH_URL = "https://api.ebay.com/buy/browse/v1/item_summary/search";
const SCOPE = "https://api.ebay.com/oauth/api_scope";
const VERSION = 1;
const CATEGORIES: Record<string, string> = { fashion: "11450", jewellery: "281" };
const TIMEOUT_MS = 20_000;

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
function secret(name: string): string {
  try {
    if (D && D.env) return (D.env.get(name) || "").trim();
    // deno-lint-ignore no-explicit-any
    const P = (globalThis as any).process;
    return ((P && P.env && P.env[name]) || "").trim();
  } catch {
    return "";
  }
}

class EbayFail extends Error {
  code: string;
  status: number;
  constructor(code: string, status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

async function timed(url: string, init: RequestInit): Promise<Response> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch {
    throw new EbayFail("ebay_failed", 0, "eBay didn't respond.");
  } finally {
    clearTimeout(timer);
  }
}

let cached: { token: string; until: number; id: string } | null = null;

async function appToken(id: string, sec: string, fresh: boolean): Promise<string> {
  if (!fresh && cached && cached.id === id && Date.now() < cached.until) return cached.token;
  const res = await timed(TOKEN_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: "Basic " + btoa(id + ":" + sec),
    },
    body: new URLSearchParams({ grant_type: "client_credentials", scope: SCOPE }).toString(),
  });
  if (!res.ok) {
    cached = null;
    if (res.status === 400 || res.status === 401) throw new EbayFail("bad_keys", res.status, "eBay refused the keys.");
    throw new EbayFail("ebay_failed", res.status, "eBay's token service answered " + res.status + ".");
  }
  const j = await res.json().catch(() => null);
  if (!j || !j.access_token) throw new EbayFail("ebay_failed", res.status, "eBay sent no token.");
  const life = Number(j.expires_in) > 0 ? Number(j.expires_in) : 7200;
  cached = { token: String(j.access_token), until: Date.now() + Math.max(60, life - 300) * 1000, id };
  return cached.token;
}

// deno-lint-ignore no-explicit-any
function trim(it: any) {
  const price = it && it.price ? Number(it.price.value) : NaN;
  const ship = it && Array.isArray(it.shippingOptions) && it.shippingOptions[0] && it.shippingOptions[0].shippingCost;
  const img = (it.image && it.image.imageUrl) ||
    (Array.isArray(it.thumbnailImages) && it.thumbnailImages[0] && it.thumbnailImages[0].imageUrl) || null;
  const seller = it.seller || {};
  return {
    id: String(it.itemId || ""),
    title: String(it.title || ""),
    price: Number.isFinite(price) ? price : null,
    currency: it.price ? String(it.price.currency || "") : "",
    postage: ship && ship.value != null ? Number(ship.value) : null,
    condition: it.condition ? String(it.condition) : null,
    image: img,
    url: it.itemWebUrl ? String(it.itemWebUrl) : null,
    feedback: typeof seller.feedbackScore === "number" ? seller.feedbackScore : null,
    feedbackPct: seller.feedbackPercentage != null ? String(seller.feedbackPercentage) : null,
    country: it.itemLocation && it.itemLocation.country ? String(it.itemLocation.country) : null,
    buying: Array.isArray(it.buyingOptions) ? it.buyingOptions.map(String) : [],
  };
}

async function search(token: string, q: string, categoryId: string | null): Promise<Response> {
  const params = new URLSearchParams({ q, limit: "50", filter: "itemLocationCountry:GB" });
  if (categoryId) params.set("category_ids", categoryId);
  return await timed(SEARCH_URL + "?" + params.toString(), {
    headers: {
      Authorization: "Bearer " + token,
      "X-EBAY-C-MARKETPLACE-ID": "EBAY_GB",
      "Accept-Language": "en-GB",
      Accept: "application/json",
    },
  });
}

export async function handle(req: Request): Promise<Response> {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const id = secret("EBAY_CLIENT_ID"), sec = secret("EBAY_CLIENT_SECRET");
  if (req.method === "GET") return reply(200, { fn: "ebay-search", version: VERSION, keys: !!(id && sec) });
  if (req.method !== "POST") return reply(405, { message: "Use POST." });
  if (!id || !sec) return reply(503, { code: "no_keys", message: "eBay keys not set up in Supabase" });

  // deno-lint-ignore no-explicit-any
  let body: any;
  try {
    body = await req.json();
  } catch {
    return reply(400, { message: "Body must be JSON." });
  }
  const q = typeof body.q === "string" ? body.q.replace(/\s+/g, " ").trim() : "";
  if (!q || q.length > 300) return reply(400, { message: "q must be a search of 1 to 300 characters." });
  const category = typeof body.category === "string" && CATEGORIES[body.category] ? body.category : null;

  try {
    let token = await appToken(id, sec, false);
    let res = await search(token, q, category ? CATEGORIES[category] : null);
    // A token eBay no longer accepts (revoked, or the cache outlived it): one new token, same search.
    if (res.status === 401) {
      token = await appToken(id, sec, true);
      res = await search(token, q, category ? CATEGORIES[category] : null);
    }
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const said = data && Array.isArray(data.errors) && data.errors[0] ? String(data.errors[0].message || "") : "";
      return reply(502, { code: "ebay_failed", status: res.status, message: "eBay answered " + res.status + (said ? ": " + said.slice(0, 200) : "") });
    }
    const all = (data && Array.isArray(data.itemSummaries) ? data.itemSummaries : []).map(trim);
    // Buy It Now only (an auction's current bid isn't an asking price).
    const items = all.filter((it: { buying: string[] }) => it.buying.includes("FIXED_PRICE"));
    return reply(200, {
      items,
      total: data && typeof data.total === "number" ? data.total : null,
      returned: all.length,
      category,
      warnings: data && Array.isArray(data.warnings) ? data.warnings.map((w: { message?: string }) => String(w.message || "")).slice(0, 3) : [],
    });
  } catch (e) {
    if (e instanceof EbayFail) {
      return reply(502, { code: e.code, status: e.status, message: e.code === "bad_keys" ? "eBay refused the keys set in Supabase" : "eBay didn't respond, try again" });
    }
    return reply(502, { code: "ebay_failed", message: "eBay didn't respond, try again" });
  }
}

if (D && typeof D.serve === "function") D.serve(handle);
