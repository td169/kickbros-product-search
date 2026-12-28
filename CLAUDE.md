# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

KICKBROS Product Search is a single-file client-side tool for a designer resale/arbitrage
business. You paste a product link (Dior, Louis Vuitton, Gucci, Moncler, Balenciaga, Goyard,
Hermès, Prada, Loro Piana, Chanel, Burberry, Christian Louboutin, tuned one by one in `BRANDS`; or
any other designer brand's site, or a retailer's page, through the generic path in "Generic
brands" below), and it finds the matching FR and UK listings, gets both prices, and works out
what to charge after the French détaxe (tax) refund — cost, sale price, client price, and
profit.

The entire app is `index.html` — no build step, no dependencies, no package.json. It's a static
page with inline `<style>` and one `<script>` IIFE, deployed as-is.

## Commands

There is no build/lint/test tooling. To validate a change:

- **Syntax-check the script** (it's inline, so extract it first):
  ```bash
  python3 -c "
  import re
  html = open('index.html').read()
  m = re.search(r'<script>(.*)</script>', html, re.S)
  open('/tmp/check.js', 'w').write(m.group(1))
  " && node --check /tmp/check.js
  ```
- **Run it locally**: `open index.html` (or any static file server). It works from `file://`
  directly — all external calls (Apify, Frankfurter, Serper) have CORS enabled.
- **Deploy**: push to `main`. GitHub Pages serves this repo directly from the branch root at
  `https://td169.github.io/kickbros-product-search/` — no separate deploy step. After pushing,
  the Pages build lags a few seconds; poll `gh api repos/td169/kickbros-product-search/pages/builds/latest`
  for `"status":"built"` before assuming a change is live.
- **UI testing**: no test framework exists. Verification in this project has been done by
  driving a headless Playwright browser against `index.html` (install ad hoc with
  `npm install playwright` in a scratch dir — it isn't a project dependency) and asserting on
  DOM state, since this is a financial calculator where silent wrong numbers are the main risk.

## Architecture

### Tab state lives on `<body data-tab="...">`, not just in JS

`switchTab()` sets `document.body.dataset.tab`, and CSS keys off it — e.g. the docked search
bar only shows via `body.dock-open[data-tab="prices"] .search-dock{display:block;}`, and the
brand-filter ☰ button only shows on Catalog via `body:not([data-tab="catalog"]) .menu-btn`. The
`<body>` tag **must** carry the landing tab's `data-tab` in the static HTML itself (not only set
at runtime) — now `data-tab="home"`, matching `id="tabHome"` having `class="tab-btn active"` and
`#homeView` having `class="view active"` in the markup. Otherwise, on a completely fresh page
load before any tab is ever clicked, the attribute is simply absent and every rule keyed off it
silently misbehaves. This exact regression shipped invisibly for a while back when Prices was the
landing tab (its docked search input just never appeared) because every manual/automated test
happened to click some other tab first, incidentally setting the attribute as a side effect.

Home (`#homeView`) is the landing tab and the first of five in the bottom bar (Home, Prices,
Catalog, Clients, Trips). It holds the "KICKBROS HUB" heading, the trip widget, then dark tiles 2
per row (`.home-tile`, `data-go` = the view to open via `switchTab`) and a full-width Settings
strip. Settings has **no tab of its own**: it's still in the `views` map and `switchTab('settings')`
still works (the "add your token" prompts use it), but `switchTab` highlights Home while it's open,
and `#settingsBack` returns there. The Marketplace tile works the same way (`#mpBack`). So does Content
(`#ctBack`; see "Content"). Prices keeps its own "Prices" heading and pitch copy.

The top bar (`.topbar`) is only there on Catalog (the ☰ brand filter) and on Prices once a check
has a result ("New product"). Everywhere else it's `display:none` and `.app` gets 12px of top
padding instead, keyed off `data-tab` and `result-active` in CSS (user, 2026-12-26: too much space
above KICKBROS HUB, worst on an iPhone). The PC layout keeps it as the space above its pages.

### PC layout (computers; on by itself since 2026-12-26)

First built as an opt-in preview (user, 2026-12-26: "i dont want this to be permanent but i want
to see what it would look like… keep the mobile as it is"), then "make it come on automatically on
computers" the same day. `localStorage` `kickbros_layout` is `'pc'` or `'phone'` once chosen on a
device; with nothing saved it's on for a computer (`pcIsComputer`: `(hover: hover) and (pointer:
fine)`, a mouse or trackpad) and off for a phone or tablet. Chosen by Settings → Layout →
"Computer layout", `?pc=1` / `?pc=0` on the address (taken off by `pcInit`), or "Use the phone
layout" at the bottom of the sidebar. The preview's own key (`kickbros_pc_layout`) is removed and
ignored, so turning the preview off doesn't keep a computer on the phone layout. The CSS only
applies in a window at least 1000px wide (`@media (min-width:1000px)` on `body.pc`), so a narrow
window still gets the phone layout; screenshots at 430px with it on and off are the same.
**To remove it**: the CSS block headed "PC layout" at the end of `<style>`, the `pc-side-*`
elements and the three `.tab-btn.pc-only` buttons in `<nav class="tabbar">`, the "Layout" section
in Settings, the `pc-cur` line in `switchTab`, and the `pcApply`/`pcInit` block after it.
- The bottom tab bar becomes a dark sidebar with every screen (Marketplace, Content and Settings
  get buttons, `.pc-only`, hidden on a phone); `pc-cur` marks the exact screen (Home's `active`
  stays as it is for the phone). The "‹ Home" links on Marketplace/Content/Settings are hidden.
- Pages are centred up to 1120px (Settings, Lookbook, Plan next trip 820; Trips 860; Marketplace
  1280). Home: widgets in a row, tiles three across. Prices: the link box is moved under the
  heading (`pcApply` moves `.search-dock` into `#pricesView`, and back when switched off; on a
  narrow window it's still `position:fixed` at the bottom), and the card is two columns (photo and
  name left, the figures right). Catalog, Clients, trip items: two columns. Marketplace: more cards
  across, filters in one row. Content: the day's three side by side; the review screen has each
  slide beside its fields. Pop-up sheets are centred windows.
- Tested headless (2026-12-26): every screen at 1440x900 with synthetic data, light and dark; the
  switch (on by itself with a mouse, the preview's old "off" ignored, `?pc=0`/`?pc=1`, reload,
  Settings, sidebar buttons, narrow window, switching off; a touch phone and a 1366px touch
  tablet left on the phone layout); the phone at 430px identical with it on and off; the usual
  suites unchanged (they now run with it on, in a narrow window).

### New look (a preview, off unless chosen; since 2026-12-26)

User, 2026-12-26: "i wont make this permanent but i want to see how much more visually slicker…
full creativity". A skin over the whole app, per device: `localStorage` `kickbros_look` is `'new'`
or `'classic'`, nothing saved = classic. Switched by Settings → Layout → "New look (preview)" or
`?look=new` / `?look=0` on the address. **Looks only**: no figure, text or behaviour changes; a
changed figure on a price card fades in where it is (Web Animations on opacity/transform, never
`filter`, so the privacy blur can't flash clear), and its text is never rewritten.
- `body.slick` (put on before the first paint by the tiny `<script id="slickBoot">` right after
  `<body>`; it has an id so the inline-script syntax check's `<script>(.*)</script>` regex skips
  it) redefines the colour variables (warm paper / champagne `--gold`, dark too) and adds: a
  floating glass tab bar with a pill that slides to the active tab (`.sl-tab-ind`; down the
  sidebar in the PC layout), screens that slide in with their first 16 items one after another
  (`.sl-st` + `--sl-i`), spring presses and ripples (`.sl-rip`), Home tiles that tilt and light
  up under a mouse, segmented controls whose thumb slides (the container's `::before`, placed by
  `--sx/--sy/--sw/--sh`), bottom sheets that glide up (pop in on a computer), a frosted top bar
  once scrolled, a spinner in the check button while a check runs, shimmer on a price still being looked up, and a new splash.
- The JS (`slickInit`, after `pcInit`) is one try/catch, so it can't stop the app starting. One
  `MutationObserver` on `body` (class/aria-checked/hidden, child lists) runs one flush a frame;
  every class change inside it is `classList.toggle(x, force)`, because `add`/`remove` record a
  mutation even when nothing changes, which would wake the observer forever.
- Entrance animations use the `translate`/`scale` properties and `backwards` fill, not
  `transform` with `both`: a transform left on a `.view` would make it the containing block of
  its `position:fixed` children (the plan-trip progress bar).
- **To remove it**: the CSS block headed "New look" at the end of `<style>`, `#slickBoot`, the
  "New look" field in Settings and the "New look" JS block after `pcInit`.
- Tested headless (2026-12-26, 430px and 1440px, light and dark): the pill on every tab (and on
  Home for Settings), tiles shown once in, the dock above the bar, the plan-trip thumb sliding to
  Luxury, the New trip sheet, off from Settings and after a reload; the classic look
  pixel-identical to before with it off.

### Two independent data-acquisition paths, chosen per brand

`BRANDS` (top of the script) maps each domain to a `build(url)` function that derives the
matching UK/FR URL from whichever one the user pasted, plus a `scrapeBlocked` flag. Each entry
also has `site` (its bare domain), which search by image needs; give a new brand one.

- **Non-blocked brands** (Gucci, Moncler, Balenciaga, Hermès, Prada, Burberry, Christian Louboutin) → `runCheck` →
  `extractInfo` → `runApifyScrape`, which POSTs a `pageFunction` to Apify's `web-scraper` actor
  (user's own token). **`pageFunctionSource()` is serialized via `.toString()` and executed
  remotely inside Apify's sandbox** — it has no access to anything in the outer script's closure
  and must stay fully self-contained (its own regexes, no shared helpers).
  **`context.page` is NOT a real Puppeteer/Playwright page object for this actor — confirmed
  against Apify's own docs and a live run.** An earlier version of `pageFunctionSource()` used
  `context.page.title()`/`context.page.$eval()`/`context.page.evaluate()`, all of which threw
  "Cannot read properties of undefined (reading 'title')" on every single real invocation —
  meaning `runApifyScrape` silently failed for every non-blocked brand, always falling straight
  through to whatever `trySerperPriceFallback` could separately find instead, with the scrape
  itself contributing nothing. This actor runs `pageFunction` directly inside the browser page,
  so DOM globals (`document`, `window`) are used straight away, and waiting for content to settle
  uses the actor's own `context.waitFor(predicate, { timeoutSecs })` in place of Puppeteer's
  `page.waitForFunction`. Re-verified live (Burberry UK/FR, Hermès UK — real `structuredPrice`
  from each page's schema.org JSON-LD) that the corrected version actually returns real data.
- **Blocked brands** (Dior, Louis Vuitton, Loro Piana, Chanel, and Goyard: see below) → `showManualMode`. Direct
  scraping was tested and confirmed blocked at the network level for Dior/LV — Apify with a
  residential proxy, a plain fetch with browser headers, and a third-party metadata API
  (microlink.io) all got 403s. Loro Piana and Chanel were added later the same way (plain
  fetch/curl 403s outright on every URL variant tried). **Re-confirmed 2026-11-29 with a real
  Apify run (datacenter proxy): Dior, LV, Loro Piana and Chanel all `Request blocked - received
  403`.** **Prada is no longer blocked:** it had been marked so only because a sandboxed
  headless browser hung on it; a real Apify run got 200 on both `/fr/fr/` and `/gb/en/` with the
  price in the JSON-LD (€3,200 / £2,900), where Google's results for Prada pages have no price at
  all and Shopping had given £2,050 for that bag. Blocked brands skip the scrape attempt entirely and
  instead: (a) build both links instantly so the user can open them, (b) let the user type
  name/price directly into always-editable fields, and (c) if a Serper API token is set,
  best-effort auto-suggest name/image/price via `trySerperFill` / `tryImageFallback`.
- **Scrape-first-then-Serper, for every brand**: even a non-blocked brand's Apify scrape can
  come back without a price on one or both sides (bot-protection hit at runtime, page layout
  changed, etc). `runCheck` now always follows up with `trySerperPriceFallback` for whichever
  side(s) are still missing a price after the scrape — same Serper lookup manual-mode brands
  use, just price/name-only (never touches the image; a missing image is `tryImageFallback`'s
  job, and re-running an image search here could stomp a perfectly good scraped `og:image`).
  Manual-entry is the last resort now, not the first response to an incomplete scrape.
- **`runCheck`/`showManualMode` can both use a brand-specific `sku(url)` extractor** (see
  Chanel/Burberry below) instead of the generic `getSku` — `runCheck` now takes a `brandKey`
  parameter for exactly this (previously it only had `brandLabel`, which isn't enough to look up
  `BRANDS[brandKey].sku`).
- **Multi-stage, code-anchored Serper price/name lookup, used by both `trySerperFill` and
  `trySerperPriceFallback`**: `serperLookup` tries Google's organic `/search` results first
  (regex-extracting a `£`/`€` amount out of the matched result's title+snippet), then a
  `"<product code> <brand name>"` text-query retry if the URL-as-query search didn't land on a
  verified product page, then `serperShoppingLookup` (the `/shopping` endpoint) if organic still
  found no price. All three stages run strictly sequentially — see the "never concurrently" rule
  below.
  - **A same-domain result is never trusted just because it "looks like a product page."** The
    old heuristic (`pathname.length > 15`) matched a Dior *customer-service contact page* just as
    happily as the real product — confirmed live. `isOurProductPage(link)` now requires the
    candidate's own URL to actually contain `productCode(url)` (case-insensitive) whenever one
    exists, which is far more specific; the path-length heuristic only survives as a fallback for
    the rare case where there's no code to check against at all.
  - **`productCode`, not `getSku`, because most brands translate the words in their links.** A FR
    link built from a UK one keeps the English slug (Chanel `ballet-flats-lambskin`, Gucci
    `gg-marmont-small-shoulder-bag-p-443497DTDIT1000`), while the page Google indexed has the
    French one, so checking for the whole last segment never matched on the FR side. The page was
    then only a "shallow" match: its snippet price was still used if it had one, but with no price
    in the snippet the code retry and Shopping were skipped, leaving FR blank with the right page
    sitting in the results. `productCode` uses the brand's own `sku()` (Chanel, Burberry) or the
    longest dash-separated piece of the last segment containing a digit (`.html` dropped); Dior
    and LV links already end in the bare code, so they're unaffected. The code+brand retry query
    now uses this bare code too. A last segment that's all code (every dash-separated part has a
    digit: Berluti's `S6490-001`, model and colour) is kept whole: `S6490` alone matched the
    `-002` colour's French page (live 2026-12-24).
  - **A price only from a page with the code in its link** (`serperLookup`, since 2026-12-24).
    When no result was this product's page, the best same-site result (`shallow`) still gave its
    snippet price, and a category page's snippet carries other products' prices (Google's results
    for "N308103 Berluti prix" were Berluti category pages with "€410", "€1,170"). With a code,
    an unconfirmed page's price is dropped; with no code at all, the old path-length guess stays.
    `serperPriceByText` likewise only takes a price from a brand-site result with the code in its
    link or a title that passes `titleIsProduct`; it used to take any page on the site.
  - **The link is searched without ad tracking** (`cleanLink(url, true)`, keeping `#` for Goyard):
    `cleanLink` also strips `gad_*` (Google Ads), `gclsrc`, `dclid`, `igshid`, `ttclid`, `twclid`,
    `mkt_tok`, `ef_id`, `s_kwcid`. A pasted ad link (`…/308103.html?gad_source=1&gad_campaignid=…`)
    was saved and searched as is, and Google Images had nothing for it.
  - **A side still without a price is searched by name last** (`priceByName`, in `trySerperFill`,
    `trySerperPriceFallback` and `genericFollowUps`; not for the search-by-code brands): it used
    to run only for a side with no link. Google Shopping had Berluti's €1,250 listing on one run
    and not the next for the same query (live 2026-12-24), and this second, differently worded
    search found it.
  - **The exact URL as a search query doesn't always find what Google has actually indexed** —
    confirmed live on Dior, where the URL-as-query search surfaced nothing but homepage/category
    pages (no real product page at all, even same-domain) for one specific item, while a
    `"<product code> <brand name>"` text query found the exact right page. But that retry query
    has its own failure mode: it can rank a *different, unrelated same-brand product* above the
    actual target (confirmed live: Google's top same-domain result for `"<code> Dior"` was a
    different product's page entirely) — so its candidates are filtered to ones whose own URL
    contains the searched-for code before being considered at all, same principle as above. This
    retry query (and the Shopping query right below, when it's built from a confirmed title) also
    appends `" France"` on the FR side — **applies to every brand's normal lookup, not only the
    text-search-only path used when a brand's UK/FR pair can't be resolved at all** (see "Not
    every brand's UK/FR link pair can be derived" below) — per explicit product instruction to use
    the same proven technique everywhere rather than treat it as a one-off Loro Piana fix.
  - **Title and price are always extracted from the same single winning result, never stitched
    across two different candidates.** An earlier version picked title from one query's result and
    price from another's independently — which let a bad match's title (Dior's own homepage)
    survive next to a price pulled from a completely different, unrelated candidate. Confirmed
    live that this combination produced a real-but-wrong price for the wrong product.
  - **Shopping is only ever queried using a name pulled from a *confirmed* product page** (i.e.
    `isOurProductPage` was true for it), or the raw URL if organic found nothing at all anywhere.
    Querying Shopping with an unconfirmed match's title (a homepage, a category page) risks a
    false "this merchant name looks like the brand" match against a completely unrelated product
    with a similar-sounding name — confirmed live: this is exactly how Dior briefly produced a
    real-but-wrong price for the wrong product, before this was fixed to require a confirmed page.
  - **Some product pages are indexed by Google with no price anywhere in the organic
    title/snippet text at all** (seen on certain LV items and on Prada) — Shopping's structured
    `price` field (sourced from the merchant's own feed, not scraped text) can still find one.
  - Verifying a Shopping result can't reuse hostname matching at all: confirmed live that every
    Shopping result's `link` is a Google-internal redirect (`google.com/search?ibp=oshop&...`),
    never the merchant's actual URL, for every brand tested. Serper does label each result with a
    `source` field (the merchant name as Google understands it, e.g. `"Prada"`,
    `"Loro Piana S.p.A."`) — `serperShoppingLookup` matches that against the brand label instead
    (via `normalizeBrandName`, which strips accents/case — distinct from the unrelated
    `normalizeForMatch` used by client duplicate-detection). Confirmed live that this correctly
    finds **nothing** for some items (e.g. a Chanel shoe with no Chanel-sourced Shopping listing
    at all, only resellers) — that's the intended outcome, not a bug: no verified listing means no
    price, never a reseller's possibly-different price passed off as one.
  - **The seller being the brand is not enough: the listing's title must be this product**
    (`shopTitleMatches`, every caller passes `{ name, code }`). Live test 2026-11-29: every wrong
    price the app produced came from Shopping matched on `source` alone — a £34 "Dior Addict Lip
    Glow" for a Lady Dior bag (raw-URL query), Dior.com's "Sac Lady **D-Joy Small**" (€4,700) for
    "Sac Lady Dior Medium", and £3,980 for a £640 Hermès sandal. A listing now counts only if its
    title contains the product code, or every word of its title (minus the brand and filler like
    "size"/"femme"/"de") is in the confirmed name and it covers at least half of that name. With
    no confirmed name (the raw-URL query), only a code match counts. Both titles are read with
    common French words as English (`shopTokens`: `EBAY_FR_EN` plus `zippee`→zipped, `basket`,
    `mocassin`, `voyage`; `SHOP_SAME` makes sneaker/trainer and plurals one word), so Berluti's
    French listing "Pochette Zippée Formula 1003" counts for "Formula 1003 Zipped Pouch". The
    Shopping query has the brand in front when the page's title doesn't (`withBrandName`, which
    also drops a "| Berluti FR" tail), which kept the answers to the brand's own listings. **And the brand's fitting
    listings must agree on the price**: live, Gucci's own listings for "GG Marmont medium
    shoulder bag in black leather" were £2,070, £2,210 and £2,300 (several leathers, all titled
    alike), and the first one taken was wrong. If they disagree, no price; a code-titled listing
    still wins outright. Expect more blanks from Shopping; that's the point.
- **A re-check searches for whichever price is still missing.** `showManualMode` only skips
  `trySerperFill` once BOTH prices are on record (catalog row or known-SKU cache), and
  `trySerperFill` skips a side whose field already has a price, and the photo search when the card
  already has a photo. It used to skip everything as soon as *either* price existed, so an item
  whose first check found only the UK price never had its FR price searched for again (reported
  on an LV scarf, M74353, whose FR price is right there in Google's result; the app's price
  parsing reads that exact snippet as 2020 fine, so the lookup was never the part failing).
- **"via Google, check" beside a price from Google** (`.price-src`, `#frPriceSrc`/`#ukPriceSrc`,
  `setPriceFromGoogle`). Set by both `applyPrice`s (i.e. `trySerperFill` and
  `trySerperPriceFallback`), cleared by `renderCard` and by typing in the field; never set for a
  scraped price. Live 2026-11-29: Google still had £2,050 for a Prada bag whose own page said
  £2,900 (and £2,070 vs £2,210 for a Gucci one), i.e. a real but out-of-date price, which no
  amount of result checking can catch. Screen only, not saved to the catalog.
- **Per-field "still looking" indicator**: while a background price lookup (Serper organic or
  Shopping) is in flight for a specific side, a small "···" (`.price-dots`, `#frPriceLoading` /
  `#ukPriceLoading`) shows next to that field, toggled by `setPriceLoading(fieldId, bool)`. It's
  cleared the moment that attempt ends — found or not — so an empty price field with no dots next
  to it is the actual signal that every method was tried and none of them found a number, rather
  than the field just not having been looked up yet. `renderCard` resets both to hidden on every
  fresh render (new check or reopening an existing catalog entry), since the dots belong to
  whichever product is currently on screen, not to a stale in-flight lookup for a previous one.

### Generic brands (any brand not in `BRANDS`), retailer links, department stores

Pasting a link from a brand that has no `BRANDS` entry used to stop at "Brand not recognised
yet". Now `startCheckFromUrl` sends it to `runGenericCheck` (or, for a retailer's page,
`runRetailerCheck`). **`BRANDS` is never changed by any of this**: a link only reaches this code
when no `BRANDS[k].test(host)` matches, and the twelve tuned brands behave exactly as before.
Everything is in the block of functions just above `checkBtn`'s click handler.

- **Brand name**: `genericBrandName(host)` looks the domain's first label up in
  `GENERIC_BRANDS` (`ysl.com` → Saint Laurent, `vancleefarpels.com` → Van Cleef & Arpels, 81
  brands, also used to find a brand's site from a retailer link), else title-cases the label.
  An unlisted brand's name is confirmed by the page's JSON-LD `brand` or `og:site_name` when they
  spell the same domain (`confirmBrandName`). The catalog row's `brand` is that name, so the
  Catalog brand filter (built from the rows' brands) lists new brands with no code change.
- **Which country** (`detectLocaleGeneric`): the first two path segments (`/gb/`, `/uk/`,
  `/en-gb/`, `/gb-en/`, `en_GB`, `/fr/`, `/fr-fr/`, `/en-fr/`, `/gb/en/`, `/fr/fr/`, 3-letter forms
  like `fra-fr`; `countryOfToken` decides which half is the country, so `fr-ch` isn't France), a
  `uk.`/`gb.`/`fr.` subdomain, `.co.uk`/`.fr`, or a `?country=`/`?locale=`-style parameter. A link
  with no country in it (Loewe serves `/eur/en/` in £ to a UK visitor; Balmain has none at all)
  is placed by the currency its scrape shows, else both sides are searched for.
- **The other country's link**, in this order:
  1. **The same link with the locale part swapped** (`genericSwapCandidates`: `en-gb` → `fr-fr`,
     `gb/en` → `fr/fr`, `uk.` → `fr.`, `.co.uk` → `.fr`; a brand profile's saved token comes
     first), **only once its scrape proves it** (`swapVerified`): the page ended up in that
     country, has the product code in its address or its own `sku`, and either tags a price in
     that currency (JSON-LD/meta/microdata) or says it's this product (canonical link with the
     code, `og:type` product, or the site redirected the swapped link to its own address for the
     code). A "not sold here" page at the swapped address has none of these, and its "you may also
     like" prices must never count. Live 2026-12-04 from a UK browser: Valentino (`en-gb` →
     `fr-fr`, £2,750 / €2,980), Van Cleef & Arpels (`gb/en` → `fr/fr`, £8,550 / €10,100) and Alaïa
     (`en-gb` → `fr-fr`, redirected to the French-worded page, £1,200 / €1,300) all verified.
  2. **Google** (`genericFindOtherLink`), one search at a time until one finds it: the code on
     that country's part of the site (`site:berluti.com/fr-fr N308103`, `localeSitePrefixes` from
     the swap candidates, at most two), `site:<domain> <code>`, `<code> France|UK` (the user's way),
     then `<brand> <name> France|UK`. Live 2026-12-24: `site:berluti.com N308103` (gl fr) only
     returned the en-us page, `site:berluti.com/fr-fr N308103` the French one. The swap candidates
     now include the English page for France too (`en-gb` → `fr-fr`, then `en-fr`; the second is
     only searched, never scraped). Only a result on the brand's own site family (same domain
     label, so `tiffany.fr` counts for `tiffany.co.uk`), in that country, with the code in its
     link (no code: `titleIsProduct`) is taken, and link, name and price come from that one
     result. The card is named from the UK page's title, the French one only if nothing else names it.
  3. Still nothing: that side is priced by text (`serperPriceByText`), as for Hermès/Loro Piana.
- **Prices** (`runGenericCheck` then `genericFollowUps`, one step at a time): Apify on the pasted
  link and the swap candidate together (2 runs, like any brand), then for each side still blank:
  an Apify run on a page Google found, the price Google showed for it, `serperLookup` on its link,
  `serperPriceByText` (by name, with or without a link), then **department stores**
  (`deptStoreLookup`). Then a photo if there's none (`findProductImage`).
- **Berluti, live 2026-12-24** (Apify 403s every Berluti page, so all from Google): the
  Formula 1003 Zipped Pouch (`N308103`) pasted as the UK link, the `en-fr` link or the ad link
  all ended with both links, £1,140 / €1,250 (Berluti's own Shopping listings) and a photo, in 10
  searches; the Stellar Sneaker `S6490-001` with its own colour's French page. The card is the normal one (`showManualMode` with `opts`: `prefill` from
  the scrape, `lookups: false`, `scrapedLook` so a scraped card doesn't get the "type it in" look;
  it now returns the row id), and `recalc()` has no generic special case.
- **Blocked brands are remembered**: an Apify result that's a bot-check page or a 403
  (`scrapeWasBlocked`; `pageFunctionSource`'s `blocked` now also knows Cloudflare's "Just a
  moment", "Attention Required", PerimeterX's "Pardon Our Interruption") marks the brand
  `blocked` in its profile, and later checks skip Apify and go straight to Google. A blocked mark
  is retried after 14 days (`BRAND_BLOCK_RETRY_MS`). Generic scrapes pass `oneTryIfBlocked`, so a
  bot-check page isn't run twice (built-in brands keep their old retry). From this Mac on
  2026-12-04 a plain headless Chromium got 403 from Celine, Saint Laurent, Bottega Veneta,
  Givenchy, Cartier, Tiffany and Rolex, and HTTP/2 errors from Fendi and Miu Miu, so expect many
  of these to end up blocked on Apify too and priced from Google.
- **Department stores** (`DEPT_STORES`): FR from Printemps / Galeries Lafayette / Le Bon Marché,
  UK from Harrods / Selfridges / Harvey Nichols, one Google search per side
  (`site:a OR site:b OR site:c <brand> <name>`). A result counts only if it's on one of them,
  mentions the brand, and is this product (code in link/title, or `titleIsProduct`); the price
  comes from that result. The card says "FR price (Printemps)" (`setPriceStore`, `#frPriceStore`)
  plus "via Google, check"; screen only, like `.price-src`. Generic brands only.
- **`titleIsProduct(title, name, brand)`**, the match used wherever there's no code: the name's
  model words (not sizes, colours, materials or bag types, `MATCH_DESC`) must all be in the title,
  size words (`MATCH_SIZES`: mini/small/medium/large/teen/baby/PM/MM/GM...) must be the same, and
  at most one model word in the title may be missing from the name. Common French words are read
  as English (`EBAY_FR_EN`: sac, petit, moyen, cuir, noir...). A name with no model word ("Leather
  Shoulder Bag") matches nothing, on purpose.
- **Retailer links** (`RETAILERS`: Farfetch, Net-a-Porter, Mr Porter, Mytheresa, Selfridges,
  Harrods, SSENSE, Matches, Harvey Nichols, Browns, 24S, LuisaViaRoma, Printemps, Galeries
  Lafayette, Le Bon Marché): a retailer's price is never used. `retailerParse` takes the brand
  and product words from the link (Harrods' `.../p/saint-laurent-le-5-a-7-shoulder-bag-000000000006896894`, NAP's
  `.../product/bottega-veneta/bags/.../andiamo-small-...`); when the words don't name a model
  (NAP's `.../saint-laurent/leather-shoulder-bag/1333010`) Google's title for that page is used.
  Then `site:<brand site> <name>` (UK, then FR) finds the brand's own page (`titleIsProduct`, fewest
  extra descriptive words first; a `BRANDS` brand's other-country page goes through its own
  `build()`), and that link is checked as if pasted (`startCheckFromUrl(link, { foundFrom })`), so
  the card shows "Found from Net-a-Porter link" (`#foundFrom`). No brand page found: it says so
  and prices nothing.
- **Brand profiles** (`brand_profiles`, `loadBrandProfile`/`saveBrandProfile`, plus a copy in
  `localStorage` `kickbros_brand_profiles` so it works without the table): per domain, the brand
  name, the locale tokens that worked for each country (`locale_kind` + `uk_locale`/`fr_locale`,
  e.g. `path`, `en-gb`, `fr-fr`; tried first next time), and `blocked`. Never consulted for a
  `BRANDS` brand. Until the table exists, reads and writes log an error and the local copy is used.
  SQL, once:
  ```sql
  create table if not exists brand_profiles (
    domain text primary key,
    brand_name text,
    locale_kind text,
    uk_locale text,
    fr_locale text,
    blocked boolean default false,
    blocked_reason text,
    updated_at timestamptz default now()
  );
  alter table brand_profiles enable row level security;
  create policy "allow all" on brand_profiles for all using (true) with check (true);
  ```
- **Logging**: every generic step (brand/locale/code/profile, both scrapes summarised, the swap
  verdict, each search, department-store hits, profile saves) goes to `serperLog`, so "Copy what
  Google returned" shows it.
- **Tested** (2026-12-04): stubbed end to end (swap verified by scrape; swap redirected and the UK
  page found on Google; Apify blocked then remembered, FR from Printemps with the "mini" listing
  refused; a Net-a-Porter link with no model name traced to YSL's page; no Apify key); and the
  real pages above replayed through the app with the real exchange rate. **Not run against live
  Serper/Apify**: no keys on the machine that built it.
- **Known limits**: a site with no country in its links (Loewe, Balmain) can't have its other
  country's page recognised, so it gets text search and department stores; a brand that only
  shows "price on request" (much of Rolex) has no price to find; a FR page's French title can't
  pass `titleIsProduct` against an English name beyond the few words in `EBAY_FR_EN`, so those
  rely on the code.

### Not every brand's UK/FR link pair can be derived from one link

Most `build(url)` functions are a simple locale-segment swap (see Gucci/Moncler/Balenciaga/
Goyard; checked against real links 2026-11-29: Gucci is `/uk/en_gb/` but `/fr/fr/` (France and the
US dropped the region part, so build() accepts both shapes), and Goyard's France is its European
store `eu_fr`, there is no `fr_fr`), Christian Louboutin keeps UK and France both on `eu.christianlouboutin.com`, `/uk_en/` vs `/fr_fr/`, same slug and code (its build() also moves any other `xx.` store to `eu.` and drops the utm/gclid tail ad links carry; it's behind Cloudflare, so curl 403s but a browser got 200 with JSON-LD prices on both, 2026-11-30), sometimes with a locale-specific word fixed up explicitly (LV's `/produits/` vs
`/products/`, Chanel's `/gb/fashion/` vs `/fr/mode/`). Chanel joins Prada in the
canonicalise-on-product-code group — confirmed live via search that the same code
(`G02819X01000C0204`) resolves under two completely different descriptive slugs per locale
(`ballet-flats-lambskin` vs `ballerines-agneau-metal`), so a locale swap that leaves the wrong
locale's slug in place is expected to still resolve. Unlike Prada's `.../p/<slug>/<code>`
though, Chanel's code comes *before* the slug (`.../p/<code>/<slug>/`), which means the generic
`getSku` (just the URL's last path segment) would land on the locale-specific slug instead of
the code — the two locales would then never dedupe to the same catalog row. `BRANDS.chanel` sets
its own `sku(url)` extractor (regex on `/p/<code>/`) for this reason; `showManualMode`/`runCheck`
both check for a brand-specific `sku` function before falling back to the generic `getSku`.

**Burberry** is a subdomain-locale brand (`uk.`/`fr.`, like Loro Piana) but — confirmed live via
curl — unlike Loro Piana, the trailing product code (`-p81047111`) IS shared across locales; only
the descriptive slug before it is translated (`long-castleford-trench-coat-p81047111` vs
`trench-long-castleford-p81047111`). Confirmed live that pasting the UK slug onto the `fr.`
subdomain unchanged still 200s and redirects to the correct French slug for the same code — same
canonicalise-on-code, tolerate-mismatched-slug pattern as Prada/Chanel — so `build(url)` is a
plain subdomain swap, no `findOtherLocaleLink` fallback needed. It also needs its own `sku(url)`
extractor for the same reason as Chanel (the shared code is a suffix, not the whole last path
segment) — and since Burberry is **not** `scrapeBlocked` (confirmed live: no 403s at the network
level, and a real Apify run returns a genuine `structuredPrice` on both locales), this is the
first brand where the `sku` override actually needs to be threaded through `runCheck`, not just
`showManualMode` — see `runCheck`'s new `brandKey` parameter above.

Two brands can't derive the UK/FR pair at all:

- **Hermès**: the descriptive URL slug is independently translated per product (e.g.
  `sandales-oran` vs `oran-sandal`) with no shared pattern, and — unlike Prada, which
  canonicalises on its trailing product code and tolerates a mismatched slug — Hermès 403s a
  locale-swapped URL that keeps the wrong locale's slug words (confirmed live), and 403s a
  slug-less/code-only URL too. There's no way to derive one locale's link from the other.
  **But the trailing code (`H021056Zv01`, colour included) is shared**, so since 2026-11-29 Hermès
  is searched by code like Loro Piana: `code(url)` + `searchQuery` →
  `"site:hermes.com/uk/en H021056Zv01"` (or `fr/fr`). Live: searching the pasted FR link only
  ever returned the UK page as an unreadable `google.com/goto?url=…` redirect, so the UK side fell
  back to a name search and once priced the sandal at £3,980; the `site:` query returns exactly
  that page, then both links exist and `runCheck` scrapes both (£640 / €635). Google also lists the
  page with a `?fbclid=…` tail titled "No information is available for this page";
  `serperCodeLookup` ranks clean links first and strips any query string from the one it takes.
- **Loro Piana**: locale is a subdomain (`fr.`/`uk.`) and the slug words are translated. An
  early pair of example links had different codes (`FAO4831_M15K` vs `FAR0854_B5VY`), but per the
  user the part before the first underscore (`FAO2625` in `...-loafer-FAO2625_30ES_37.html`) is
  the product id, and Google finds the other locale's page by searching `"fr.loropiana FAO2625"`.

  So Loro Piana is searched **by id, never by link or name** (explicit product instruction,
  after the name search below gave €950 for a €990 loafer). `BRANDS.loropiana` has `code(url)`
  and `searchQuery(code, locale)`; `productCode` prefers a brand's `code()`. Both
  `findOtherLocaleLink` (link only) and `trySerperFill` (name and price, each side, replacing
  `serperLookup`/`serperPriceByText` for this brand) call `serperCodeLookup`. It accepts only a
  result on that locale's subdomain whose link contains the id, takes link, title and price from
  that one result, and falls back to Shopping only with that page's title. If it finds nothing,
  the price stays blank: nothing looser is tried. The old `findOtherLocaleLink` took the first
  page on the other subdomain from a search for the pasted link, so a similar item's page (and
  price) could be adopted as "the FR link". `serperSearch` caches a response for 5 minutes, so
  the code search shared by both steps is only paid for once.

  **The query is `"site:fr.loropiana.com FAE8124"` now, not `"fr.loropiana FAE8124"`** (live
  2026-11-29: the old form returned the `pt.`/`at.` sites' pages, correctly rejected, so nothing
  at all). The id covers every colour (`_8000`, `_MB97`, `_D840`…), so `BRANDS.loropiana.variant`
  passes the pasted colour and `serperCodeLookup` prefers it, falling back to another colour of
  the same id. **The full colour code is searched first**
  (`"site:fr.loropiana.com FAE8124_8000"`): live, that returned the page with "890.00 €" in its
  snippet, while the id alone returned the same page with no price. In `serperCodeLookup` the
  colour search only counts that colour's page; the id search, run only if needed, takes any
  colour of the id (that colour first). Link, name and price always come from one result.

For these, `build(url)` deliberately returns an identical `{ uk, fr }` pair. `startCheckFromUrl`
already had a generic fallback for exactly this ("couldn't work out the FR/UK pair — paste both
manually below", reusing the `manualPanel`/`manualUk`/`manualFr` inputs) — rather than build
bespoke UI, these two brands just trigger it, but only as a last resort now:

- First, `startCheckFromUrl` tries `findOtherLocaleLink` — the same Google/Serper method used
  everywhere else in the app, searching for the pasted URL and looking through the results
  (organic first, then Shopping/sponsored listings) for one on the same site matching the
  *other* locale's `localePatterns` entry. If found, the pair is complete and it proceeds
  straight into `runCheck`/`showManualMode` — no user input needed at all.
- **If that comes back empty (no Serper token set, or genuinely no matching result — confirmed
  live this does happen, e.g. Google's top 10 results for a Hermès product's exact URL contained
  only that one page itself, no FR equivalent at all), the app used to show *nothing***: an empty
  manual-paste panel with no card, even though Serper could clearly still find a real name and
  often a price from the single link that WAS pasted. Resolving the UK/FR pair and finding
  name/price/image for that one link are two separate problems, and failure of the first must
  never block the second. Now: whichever locale `detectLocale` recognises gets `showManualMode`
  called immediately with that side's real URL, the other side left as `''` (never duplicated
  into both — that would make "the FR price" just re-find the UK page's price under a different
  label), and — **explicit product instruction: never make the user paste a second link just to
  see a price, that defeats the point of the tool** — `trySerperFill` finds the blank side's
  price anyway via `serperPriceByText`, a locale-flavoured TEXT search (product name + brand,
  `+ "France"` for the FR side, per the same instruction) rather than ever requiring a URL for
  it. Confirmed live (Loro Piana) that this is not just a fallback but often *more* reliable than
  the URL-as-query technique the rest of this file uses — Google's ranking for "exact URL as
  query" measurably varies run-to-run for this pattern (confirmed live: the identical query
  returned 10 results one moment and 1 the next), while a plain descriptive text query
  consistently surfaced the right page and price both via organic snippets and via Shopping.
  `sameBrandSite`/`baseDomain` (distinct from `sameSite` — see below) verify a text-search
  candidate belongs to the brand's own site family regardless of *which* locale subdomain it
  happens to be, since there's no concrete URL for that locale to compare against.
  The missing side's link stub is still visibly marked (`.stub-missing`, just "UK/FR link not
  found": it used to add "(price found anyway)", but it's set before any search runs and the live
  test showed it beside an empty price box) and `manualUk`/`manualFr` are pre-filled with the known side, but the manual
  panel is **not** force-opened any more — adding a real link for that side is now an optional
  nicety (open/screenshot the actual listing), never something blocking the check, so pasting one
  later just completes the *same* catalog row (`findExistingBySku` matches on the known side,
  which never changes across that transition) instead of creating a duplicate.
  - `showManualMode` itself also checks whether an *existing* catalog row already has the side
    that's blank this time (`ukUrl = ukUrl || (existing && existing.url_uk) || ''`, same for FR) —
    a transient `findOtherLocaleLink` failure on a re-check must not regress an item that already
    had both links on file back into "needs manual entry."
  - Only when `detectLocale` can't even tell which locale the pasted link itself is does the app
    fall back to the fully-blank manual panel, since there's nothing safe to show yet.

Hermès still scrapes normally via `runCheck` once both links exist (found automatically, typed
in, or already on file) — only the *pairing* was ever the problem, not the price lookup. Loro
Piana is manual end-to-end either way since it's also `scrapeBlocked`.

### Serper calls must run strictly sequentially, never concurrently

This is the single most important non-obvious constraint in the codebase. Firing more than one
Serper request at a time — even two harmless `/search` calls with nothing else going on — was
empirically found to make Google's own ranking unstable for the "exact URL as query" pattern
this app relies on, sometimes returning a completely different product. `trySerperFill` and
`tryImageFallback` await each call before starting the next; do not refactor these back to
`Promise.all`. The same goes for `runCheck`'s follow-ups after a scrape: `serperFollowUps` runs
the price fallback and then the image fallback in turn (they used to be fired side by side).
**Since 2026-12-12 `serperSend` enforces it for the whole app**: every Serper request (Lens and the
Marketplace's background photo search included) waits for the one before it to finish
(`serperChain`), and `serperActive` counts requests waiting or in flight, so background work can
hold back until a price check is done. `serperSendNow` is the old body; don't call it directly.

Image URLs from Serper's `/search`/`organic` results point at the source site's own CDN and are
blocked by the same bot protection as the page itself. `serperImageSearch` uses the `/images`
endpoint's `thumbnailUrl` (hosted on `gstatic.com`) instead of `imageUrl`, since that's the one
that actually loads.

**White background first** (user, 2026-12-24: Google's first picture for "Goyard Saint Louis PM"
was a woman carrying it, for "Artois PM" a woman in a living room). `serperImageSearch` asks for 10
pictures and `pickWhiteImage` reads each thumbnail's outer edge (`imgWhiteEdge`: a 48px copy, the
3px ring, a pixel is white when its lowest channel is at least 225 and its channels are within 22 of
each other, so light grey up to about #e1e1e1 counts and Hermès' beige doesn't). Google's order is
kept: the first picture at 0.8 or more wins, else the whitest at 0.5 or more, else Google's first as
before. The thumbnails are loaded all at once (image loads, not Serper calls). Each pick is in
`serperLog` ("photo pick").

**Where the photo comes from** (`findProductImage`, every check's photo search since 2026-12-24),
one search at a time until one finds it: Google Images for the UK page, the French page (each
without tracking or `#`), then `<brand> <code>` keeping only pictures whose page link or title
has the code, then `<brand> <name>` keeping only pictures titled as this product
(`titleIsProduct`). Live: Dior's `KCQ209LCS_S62K` page had no pictures on Google, while "Dior
KCQ209LCS_S62K" gave that exact slide (resellers' photos with the code in their titles); the name
search brought other colours, which the title check leaves out. Nothing that passes: no photo. The Marketplace's photo search is separate and unchanged. On the same
day 30 catalog photos that were lifestyle shots were replaced by hand-checked white-background ones
(the old links are in `~/.kickbros-restore/catalog-photos-2026-12-24.json` on the laptop, to undo);
Hermès/Prada/Moncler studio shots on beige or grey were left as they are.

Because calls are sequential and each takes a moment, the user can easily open a new product
before a previous one's image search resolves. `trySerperFill`/`tryImageFallback` used to guard
every step with `if (current.catalogId !== id) return;`, which bailed out of the whole
in-flight chain the instant that happened — silently dropping the image for the product it
belonged to. The fix: the image portion of both functions now always calls
`updateCatalogEntry(id, { image_url: img })` regardless of what's on screen, and only
conditionally touches the live `<img>`/`current.imageUrl` when `current.catalogId === id`.
Persistence and on-screen rendering are deliberately decoupled for this reason — don't
reintroduce a single guard that does both. (`applyName`/`applyPrice` inside `trySerperFill`
stay screen-only-guarded on purpose: unlike the image, they read/write live DOM fields, so
applying them to a stale id would mean writing into fields that belong to whatever's on screen
now, which would corrupt the wrong product's name/price instead.)

### A same-domain Serper result isn't automatically the right *page*

`serperLookup`'s hostname-matching fixes "wrong domain" results, but not "right domain, wrong
page." When Google hasn't indexed the exact product URL well, the only same-domain result it has
can be the brand's own homepage, a category page, or (confirmed live, Dior) even a
customer-service contact page — any of which used to get treated as a perfectly good product
name/price if it merely had a long-enough URL path. See the code-anchored `isOurProductPage`
description above (under "Multi-stage, code-anchored Serper price/name lookup") for how a
candidate now actually has to be verified against the specific product being searched for, not
just plausible-looking.

Domain matching itself is done by `sameSite(hostnameA, hostnameB)`, not a raw `.includes()` — it
strips a leading `www.` from both sides and allows either to be a subdomain of the other, which
matters in practice: `chanel.com`'s Google-indexed FR result has no `www.` prefix at all while the
site's own canonical UK link does, and a plain substring check would silently reject a perfectly
genuine same-site match over that alone. This governs organic results; `serperShoppingLookup`
can't reuse it at all (see above — Shopping results never carry a real merchant URL to check).

`sameBrandSite`/`baseDomain` are a **different, deliberately looser** pair used only by
`serperPriceByText` (see "Not every brand's UK/FR link pair can be derived" above) — `sameSite`
intentionally does NOT treat two different locale subdomains (`uk.`/`fr.`) as the same site, since
most other call sites are verifying against one *specific known* locale's URL. `serperPriceByText`
has no such URL to compare against — it just needs to confirm a text-search result belongs to the
brand's site family at all, regardless of which locale subdomain — so `baseDomain` strips any
leading `www.`/2-3-letter subdomain (`uk.`, `fr.`, `us.`, `ii.`, `hu.` — confirmed live these all
exist for `loropiana.com`) before comparing.

`cleanTitle` is a second, independent, narrower safety net on top of all the above: if a title,
once the trailing `| Brand` stripped, is *just* the brand name on its own, it returns `null`
instead of that bare name — same as "no title at all." `applyName` in both `trySerperFill` and
`trySerperPriceFallback` checks the *cleaned* result before deciding whether to touch `#prodName`,
not the raw title. This only ever catches a title that's *exactly* the brand name, though — a
longer plausible-but-wrong marketing string (e.g. Dior's actual homepage title,
`"DIOR - US Official Online Boutique | Fashion and beauty ..."`) slips straight past it, which is
why `serperLookup` now nulls out the title itself for anything that isn't a confirmed product
page, rather than relying on `cleanTitle` to catch it downstream.

**A real, pre-existing bug, unrelated to any of the above and predating this session entirely:**
`hostMatches.find(looksLikeProductPage)` (and the equivalent for Shopping-style filtering) passed
the *whole result object* to `looksLikeProductPage`, which expects a link string —
`Array.prototype.find`'s callback always receives `(element, index, array)`, so this needs to be
`hostMatches.find(r => looksLikeProductPage(r.link))`. The bug swallowed itself silently (`new
URL(object)` throws inside `looksLikeProductPage`'s own try/catch, caught, returns `false` for
every candidate) — meaning a real product page never won over the brand's own homepage even when
both were same-domain candidates in the same result set. It went unnoticed for a long time because
the code used to also fall back to *any* off-domain "looks like a product page" match (see
below), which was written correctly and happened to mask this one; removing that off-domain
fallback (per explicit user instruction not to trust unverified third-party sites — a reseller
can carry a genuinely different price for what only looks like the same item) is what surfaced
it. If a same-domain "prefer the deeper/more specific match" comparison is ever added again
elsewhere, double-check the callback actually receives a link string, not a result object.

### Price parsing

`parseMoney` must handle UK format (`1,090.00`, comma thousands / dot decimal) and FR format
(`1 090,00`, space thousands / comma decimal) — it disambiguates by treating whichever of `,`/`.`
appears last in the string as the decimal separator. The regexes that extract a price substring
from scraped text (in `pageFunctionSource`) or a Serper snippet must allow spaces inside the digit
run for the same reason, or FR prices over ~€1,000 silently truncate.

A price a page tags for machines (JSON-LD `offers.price`, `product:price:amount` meta, microdata
`itemprop="price"`) goes through `parseTaggedPrice`, not `parseMoney`: it's a plain number with a
dot for decimals, and `parseMoney` read Van Cleef & Arpels' `"8550.0"` as 85,500 (a dot followed
by anything but exactly two digits counts as a thousands separator there). Three decimals
(`"1.250"`) still goes to `parseMoney`, since some sites write 1,250 that way. This applies to
every brand. `extractPrice` tries JSON-LD, then the meta tag, then microdata (each only in the
right currency), then the page text; `pageFunctionSource` also returns `finalUrl`
(`location.href`), `canonical`, `og:type`, `og:site_name` and the JSON-LD product's `name`,
`brand` and `sku`/`mpn`, and reads an AggregateOffer's `lowPrice`.

Serper results share `GBP_PRICE_RE`/`EUR_PRICE_RE`, which only accept plain digits or groups of
three (`1,090`, `11 400`, `2.020`) plus optional decimals. The older "any run of digits, dots and
spaces" pattern joined a number in a product name onto the price: Chanel's
`"Sac classique 11.12. 11 400,00 €"` read as €111,211,400. A space between groups is only allowed
in the French suffix form (`11 400 €`); after a `£`/`€` sign it would join the next number on
(`"£860 100% calfskin"`). `pageFunctionSource` keeps its own copy (it runs inside Apify).

The text searched is `resultText(r)`, not just title + snippet: Google often puts a product's price
on its own rich-result line ("€2,020.00 · In stock"), which Serper returns in other fields
(`attributes`, `price` + `currency`, etc). Field names weren't confirmed against a live response,
so it reads every field except `link`/`sitelinks`/images, joined with `" · "` so numbers from
neighbouring fields can't run together.

`serperLookup` also prefers a code-matched page in the link's own country (`sameLocale`: same
first path segment, e.g. `fr` in `chanel.com/fr/mode/...`) and treats a price as "missing" per
currency (`missing()`). Chanel, Gucci, Dior and Prada keep both countries on one host with the same
id, so the UK page passed every check for the FR lookup; its £ counted as found, the code retry and
Shopping were skipped, and FR came back blank.

If the € price is still missing after the code retry, `serperLookup` searches the FR link again
on English Google (`serperSearch(..., english = true)` → `gl: gb, hl: en`) before Shopping. That
is the search the user does: they saw Chanel's 11.12 bag as the first result there with
"14 000 €", while the app's `gl: fr` searches came back without it. Only a code-matched page's
price is taken.

Still missing after that, `serperLookup` runs one `site:` search for the code on that country's
part of the site (`site:uk.louisvuitton.com/eng-gb M12926`, `site:dior.com/fr_fr <code>`; the
first path segment is added only when it looks like a locale) before Shopping, taking a price
only from a code-matched page in the same locale. Live 2026-11-29: Google's snippet for LV's UK
page carried "£2,120.00" on some runs and not others; this search returned it.

**Debugging a wrong/blank price: ask the user for Settings → "Copy what Google returned".**
`serperLog` records every `/search` and `/shopping` call (query, gl/hl, raw results, reused cache
hits too, never the token) since the last check started (`startCheckFromUrl` / `manualCheckBtn`
clear it). Two rounds of Chanel fixes were guesses because nobody could see Serper's actual
response; read the log before changing lookup logic again.

### Pricing engine (`recalc`)

FR price → cost after détaxe refund → sale price at target margin → **capped by `SAVE_CAPS`**, a
table of max-allowed customer savings (in £) by UK RRP band → client price → profit at each.
`SAVE_CAPS` is a real business rule, not a smoothed curve — it has an intentional discontinuity
where the £2,001–£3,000 band's cap (£230) is lower than the £1,501–£2,000 band's (£270). Don't
"fix" this.

**Client price replaced the reseller/B2B price** (user, 2026-12-27: "replace reseller/b2b price
with the client pricing we done"). It's the lookbooks' rule, one function for all three places
(`clientPriceFor(brand, name, our, market)`, with `marketBrandFor`, `lbIsShoe` and the `LB_*`
constants, defined right after `settings` so the card can use them at start-up): the sale price in
the field (typed or suggested), to the whole pound, + 5%; **10% under the market price instead
whenever the product has one, whatever the brand** (user, same day: "regardless of brand if it has a
market value do the market value instead"; Chanel/Hermès shoes included); both to the nearest £5.
Goyard, and Chanel/Hermès except shoes, are only the brands that say "no market price yet" without
one (and that a lookbook searches Google Shopping for). The card reads the
market price from its catalog row (`catalogRows`, so a product not saved yet has none), the product
sheet from its own Market price field (it follows typing there). Beside the label it says how
(`showClientPrice`: "sale price + 5%", "10% under market £2,000", "+ 5%, no market price yet").
"Profit at client price" is per item. It's display only: the `reseller_price` column is no longer
written (old rows keep theirs; nothing reads it), and the Settings field "Reseller discount" is
gone. Tested headless (2026-12-27, 27 checks: card and sheet for LV, Dior capped, Goyard with and
without a market price, Chanel shoes, Hermès with none, typed sale and market prices, no write on
opening, no `reseller_price` in any write, the blur, a lookbook's prices; then 32 with Chanel shoes and
an LV bag that have a market price at 10% under it, a cleared one back to + 5%, the lookbook's
message and its market field for an LV page).

### Catalog (Supabase `products` table — shared across devices)

Replaced the old localStorage-only History. Every check (scraped or manual) is inserted via
`addCatalogEntry` and live-synced via `updateCatalogEntry`/`scheduleCatalogSync` as the user
types — see `recalc()`'s tail and the `prodName` input listener. `current.catalogId` must be
set to `null` before rendering a *new* check's card, or edits get written into the previous
row. `current.nameSource` (`'guess' | 'scrape' | 'serper' | 'user'`) exists purely to stop
async Serper results from clobbering a name the user already typed — it's in-memory app state
only, **not** synced to Supabase (the schema originally had a `name_source` column for this;
removed as unhelpful data to have sitting in the catalog, but the JS variable itself is still
load-bearing for the clobber-prevention logic and must stay).

Writes are debounced (500ms via `scheduleCatalogSync`), not fired per keystroke — Supabase
inserts return the row (`select().single()`) so `current.catalogId` can be set from the
response; there's no client-generated id anymore (`gen_random_uuid()` is server-side).

The client variable is named `db`, not `supabase` — the CDN script's global is
`window.supabase`, so naming the instance the same would shadow it and break
re-initialization when the user edits the Settings fields.

`loadCatalog` reads every row, 1,000 at a time. It used to stop at the newest 300, which hid old
trips' items (see "Trip items").

Schema has an `image_url` column (added later — persists whatever image Apify's `og:image` or
a Serper Images fallback found, so it survives reopening the entry) but no `manual_mode` or
`rate` column: manual-mode styling on reopen is inferred by looking up the stored `brand` name
against `BRANDS[...].scrapeBlocked`, and reopening an old entry fetches a *fresh* exchange
rate rather than restoring a stale historical one. `sku` is `getSku(url)` — just the URL's
last path segment — computed for every brand now, not only Dior/LV (that's still a separate,
localStorage-only concept: the known-SKU *cache*, below).

**Until the `image_url` column actually exists in the live Supabase table, every
`updateCatalogEntry` call made through `buildCatalogPatch()` fails outright** — PostgREST
rejects the entire PATCH (not just the unknown column) with `PGRST204`, logged via
`console.error` but never surfaced in the UI. Since `buildCatalogPatch()` is what
`scheduleCatalogSync()` sends after every `prodName`/`frPrice`/`ukPrice`/`quantity`/`saleVal`
edit, this silently breaks *all* live-editing of an existing catalog row, not just its image —
confirmed live: editing the name/prices on a freshly-created entry left the row exactly as
the initial `addCatalogEntry` insert, even though the UI showed the edited values. Writes that
build their own narrower patch object without `image_url` (e.g. the status-pill's
`{ status: next }`, or tagging a trip with `{ trip_label }`) are unaffected. Check with a
lightweight probe (`select=id,image_url&limit=1` against `/rest/v1/products`) before assuming
catalog editing works end-to-end; the anon key can't run the `alter table` itself.

Re-checking the same product (same brand + `sku`) updates the existing row instead of inserting
a new one — `findExistingBySku(brandLabel, sku)` runs before both `runCheck` and
`showManualMode` decide whether to `addCatalogEntry` or `updateCatalogEntry`. This matters
because pasting the same link twice used to silently create a second row every time; a real
example of exactly that (one Louis Vuitton item checked 4 times in one session, 3 of the rows
completely empty) was found and cleaned up in the live catalog while building this. When
merging in a fresh scrape's result (`runCheck` only — `showManualMode` never overwrites with a
"fresh" value since it doesn't scrape), a `null`/failed price from *this* check must never
clobber a good price the existing row already had — always merge as
`info.ukPrice != null ? info.ukPrice : existing.uk_retail`, never just `info.ukPrice`.

Catalog rows (`buildCatalogRow`, shared by the Catalog tab, Trip Detail, a client's purchase
history, and the request-linking/client-linking pickers) intentionally show as little as
possible: no brand text, no status pill (status is only editable from the product-detail modal
now — see below). The sub-line is just the bare figures in a fixed order — FR retail, UK
retail, sale price, then profit (green if positive, red if negative via
`trip-net-pos`/`trip-net-neg`, the same classes Trips uses) — no "FR price:"-style labels, no
trip label, no date (callers that want the trip label, e.g. client purchase history, append it
to the row's `.catalog-sub` themselves after the fact rather than teaching the shared builder
about it).

Only two statuses exist: `stock` and `sold`. A third, `missed_sale`, existed originally but was
removed — the business never actually used the distinction (an unsold item just means it's
still in stock, not a separate failure state) — so `STATUS_LABEL`/`STATUS_ORDER` only list
`stock`/`sold` and `cycleStatus` just toggles between them. If a live table still has old rows
with `status = 'missed_sale'` in it, run this once in the Supabase SQL editor (the anon key
can't run DDL) to migrate them and lock the column back down:

```sql
update products set status = 'stock' where status = 'missed_sale';
alter table products drop constraint if exists products_status_check;
alter table products add constraint products_status_check check (status in ('stock', 'sold'));
```

### Product-detail modal (Catalog / Trip Detail / a client's purchase history)

Tapping an existing product from any of those three places used to route back into the
Prices-tab card (`reopenCatalogEntry`) — the same UI a live check uses. That's gone: the card is
now exclusively for a fresh, in-progress check (nothing meaningful to delete or link a client to
until it's actually saved), and viewing/editing something already in the catalog opens
`#productDetailOverlay` (`openProductDetail(entry)`) instead — a modal, not a tab switch, so
whichever list it was opened from is still there underneath once it closes. It duplicates the
card's pricing math (`recalcProductModal` mirrors `recalc()` — same détaxe/margin/SAVE_CAPS/
reseller rules) rather than sharing it, since the modal deliberately skips the card's "auto-fill
the sale price until the user overrides it" behavior (an existing catalog row already has a real
recorded price, not a fresh suggestion). `refreshAfterProductChange()` re-renders whichever of
Catalog/Trip Detail/Client Detail is actually on screen after an edit or delete, since the modal
itself doesn't track which one opened it.

**It must look like the Prices card** (user instruction, 2026-12-04: a product looked different
from the catalog than on Prices). Same classes (`.card-top`, `.ledger`, `.card-footnote`,
`.status-row`), same rows, labels and order as `#card`, with `pm`-prefixed ids: FR/UK price,
the "12% détaxe" stamp on Cost after refund, "Your sale price"
(`#pmSale`), vs UK RRP with the tier-cap badge (`#pmDiscountVal`/`#pmCapBadge`), Client price,
Quantity, Profit at sale price / at client price, Total profit / spend (plus profit as a % of
spend, `profitPctText`, `#pmTotalPctVal`/`#totalPctVal` on the card), then the footnote with
"refresh rate" (`#pmRefreshRate`, `loadProductModalRate`; a failed rate says so in
`#pmFootnote`) and Status. A missing link says "FR link not found" like the card. An empty sale
price shows the suggestion as the field's placeholder (never filled in). After that come the
modal's own parts: trip, client, then **Market price (with Suggest/eBay) further down, reached by
scrolling** (the sheet opens scrolled to the top), then delete. A row added to `#card` belongs
here too, and any new figure id goes in the `body.hide-sensitive` list; the modal has its own eye
button (`#pmEyeBtn`). Left of the eye, a search icon (`#pmGoogleBtn`, an `<a target="_blank">`, user request
2026-12-24) opens Google for brand + name (`googleQueryFor`: the name as it is in the field now, the
brand left off when the name already has it, "Goyard Boston 45"); nothing to search, it does nothing. The settings handler updates every `.stamp`, not just the card's.

This is also the only place the optional client link (`products.client_id`) lives — see Clients
below. The main Prices tab never shows client-linking UI, on purpose.

The `deleteConfirmOverlay` dialog is generic: `askConfirm({ title, text, button, onConfirm })`
(`confirmDeleteProduct(id)` is one caller; it says which trips the product is on, since they keep
their copy). The delete button only shows when the modal was opened from the Catalog:
`openProductDetail(entry, from)` takes `'catalog' | 'trip' | 'client' | 'legacy'`. Opened from
Trip Detail, the same spot is "Remove from trip", which asks first and deletes that trip's
`trip_items` row only (see "Trip items"). From a client's purchases or requests it shows neither.

**Two kinds of entry.** A trip's row (from Trip Detail, or a client's purchase made on a trip) is a
`tripItemView`: the product's name/photo/links with that trip's own figures, and `entry.tripItem`
the `trip_items` row. Then prices, sale price, quantity, status, client and **notes** (`#pmNotes`,
trip items only) save to `trip_items` (`buildPmItemPatch`), while a name edit goes to the product
and the item's `product_name`, and photo/market price stay the product's. Otherwise it's a catalog
product and everything saves to `products` as before. **Nothing is saved just by opening it**
(`pmDirtyFigures`/`pmDirtyName`): it used to recompute profit at today's rate (and save the
suggested sale price when there was none) the moment the rate loaded, so just looking at an old
trip's item changed that trip's totals. **No "Part of trip"** (user, 2026-12-26: a product isn't
part of a trip, the same product can be bought on any of them): the sheet says "Last purchase:
<trip>" (`renderPmTrips`/`pmLastPurchase`), the latest trip the product is on (its `trip_items`
rows, or `products.trip_label` before that SQL), by the trip's start date, else the month in its
name, else when the row was added, with the start date after the name when the trip has one.
Opened from a trip's row it's still the product's latest trip. Nothing at all with no trips.
**No exchange rate row** either (same day, on the card and the sheet): the rate is still fetched
and used, just not shown.

### Search by image (Prices screen, `#imgSearch`)

A widget under "Prefer to paste both links yourself?" that turns a photo into a brand-site link
and hands it to `startCheckFromUrl()`. It never prices anything itself and doesn't touch the
link-paste flow: prices, name, photo and the catalog row all come from the normal check. Code is
the `is*` functions plus `runImageSearch`/`serperLens`, just above the `refreshRate` handler.

One `<section data-state="idle|crop|running|results">`. Idle is a single big button (opens the
file picker; `accept="image/*"` with no `capture`, so a phone offers camera or library) and the
drop target. A photo also arrives by paste (`document` `paste`, Prices tab only, images only, so
pasting a link still goes to the search bar). CSS hides it with the rest of the intro once a
result card is up (`body.result-active:not(.dock-open)`), and it comes back whenever the search
bar does ("New product", or pasting a photo, which sets `dock-open` itself).

**The fixed search dock covers the bottom of the Prices page**, so
`body.dock-open[data-tab="prices"]` adds the dock's height to the body's bottom padding (and
`.img-search` has a matching `scroll-margin`). Without it the widget's last row of buttons sat
under the dock with nothing left to scroll: reported by the user as "can't scroll down to crop or
new photo". Anything else that grows at the bottom of Prices while the dock is open relies on this
padding too. On touch, the crop wrap and box are `touch-action:pan-y` and only the corner handles
are `none`: the photo is most of a phone screen, and with `none` on all of it a swipe starting
there never scrolled. A swipe the browser takes over fires `pointercancel`, which puts the box
back where the drag started. `.is-actions[hidden]{display:none}` is needed because `display:flex`
on the class beats the `hidden` attribute.

Steps, strictly one after the other (the "Serper calls never run concurrently" rule applies):

1. **Crop and upload.** The crop box is fractions of the photo (`isCrop`), pointer events for
   mouse and touch. `isCroppedBlob` draws the crop to a canvas, long side 1200px at most, JPEG.
   It's uploaded to the public Supabase Storage bucket `lookup-images` under a random UUID name
   (Lens needs a URL, not a file).
2. **Google Lens** via Serper, through the **Lens relay** (below): body
   `{ url, gl: "gb", hl: "en-GB", location: "United Kingdom" }`, so the UK is always asked for
   explicitly and the phone's own location never matters. If Serper answers 400 to that, `serperLens`
   tries `{ gl: "gb", hl: "en" }`, then the bare `{ url }`, and logs which one it accepted in
   `lensLog` ("lens request accepted"). Whether Serper's Lens really honours `location` hasn't been
   seen in a live response yet; that log line is the place to check. **The upload is deleted in a `finally` right
   after this call, found or not**, because client screenshots can hold personal details.
   `remove()` reports no error when a policy blocks it, it just returns nothing deleted, so an
   empty answer counts as a failed delete and the widget tells the user to delete the file by hand.
3. **Sort the matches** (`isSortMatches`): a link counts as a brand's only if its host is the
   brand's `site` or a subdomain (`isBrandKeyForHost`; `BRANDS[k].test` alone is a substring check,
   too loose for links picked automatically), is a product page (`isProductLink`), and is one
   `startCheckFromUrl` can use (`isUsableLink`: `build()` gives a UK/FR pair, or it's already a UK
   or FR link for Hermès/Loro Piana). One candidate per product (`productCode`), the UK link when
   there is one. **UK first** (user instruction: their own Lens on a UK phone gives UK stores, the
   app sometimes gave US links): `isLocaleRank` is 0 for a UK page (generic `UK_LINK_RE` markers
   `uk.`/`gb.`, `.co.uk`, `/gb/`, `/uk/`, `en_gb`/`en-gb`, `eng-gb`, `uk_en`, or the brand's own
   build()/localePatterns), 1 for FR, 2 for anything else, and candidates are sorted by that rank,
   then Lens's order. **Another country's page is never offered as is:** for brands whose `build()`
   converts it, the candidate's link becomes `build(link).uk` (`ukVersion`, labelled "UK version",
   `origLink` kept); a real UK page of the same product beats a converted one. For Hermès/Loro Piana,
   which build() can't convert, when no usable candidate is left `runImageSearch` runs
   `findOtherLocaleLink(link, …, 'uk')` for at most two such pages, one after the other, and adds
   what it finds as "UK version".
4. **Fallback, only when step 3 finds nothing:** one normal `serperSearch` for
   `site:<brand site> <item name>`, the brand and name taken from another country's brand page if
   Lens found one, else from the brand most often named in the match titles (`isBrandFromText`),
   with the shop's name cut off the title (`isSearchTitle`). Same sorting applied to its results.

5. **The text in the photo** (`isReadPhotoText`/`isParsePhotoText`/`isPhotoVerdict`/
   `isFindPhotoItem`). Lens matches pages that *show* the photo, and a brand page shows other items
   in its "you may also like" row. Live 2026-11-30: a screenshot of LV's "Wintry Double Face Wool
   Jacket 1AL5EY" gave five LV pages for other items (the jacket was only in their carousels), and
   tapping one priced a crewneck. So the **whole** photo (not the crop) is read on the device with
   Tesseract.js 5.1.1 (jsdelivr, SRI, loaded only on first use, ~5MB, 30s limit, run alongside the
   upload and Lens, never fails the search). Codes are any code-like tokens, compared with OCR's
   letter/digit mix-ups evened out (`isCodeKey`: it read 1AL5EY as "1ALSEY"); the name is the line
   just above the first code. Each brand-site candidate gets `photo`: `'code'` (its link's
   `productCode` is the photo's), `'name'` (≥75% of name words shared), `'differs'` (under 60% of
   the photo's name words, English pages only: an FR page's French title can't be held against
   an English name), or null. If no candidate is `code`/`name`, one `site:<brand site> "<name>"`
   search runs, then (only if that finds nothing) one for the code, keeping only pages that match.
   The photo's item goes first with "Same code/name as photo"; the rest show "Name differs from
   photo", and if every page differs the message says not to price them. Tested headless (WebKit and
   Chromium) on the real screenshot with stubbed Lens/Serper; not yet against a live Lens response.
   Also from this case: French pages of build() brands are now turned into "UK version" like US
   ones; left French they sorted below every converted US page and could fall out of the five shown.

**Nothing is priced until the user taps a card.** Up to 5 brand-site candidates; "Best match"
only when Lens found exactly one, never for name-search results (those say so, since a name can
match a different item). Other matches (resellers, a brand page for another country) show as
plain links that open in a new tab. No brand-site match says "Couldn't find this on a brand
site" with those links. The candidates stay in the widget after a tap, so a wrong pick is fixed
from "New product" without paying for another search.

**Lens relay (`supabase/functions/lens-proxy/index.ts`).** Calling Serper's `/lens` straight
from the phone failed with "Load failed" (reported by the user). Serper's CORS preflight and error
responses do carry `Access-Control-Allow-Origin: *` (checked with curl), so the exact cause
couldn't be pinned down without a real key; the relay takes the browser out of it either way. It's
a Supabase Edge Function (v2 also relays every other Serper search, see "O2 mobile data blocks
google.serper.dev" below): OPTIONS answers with CORS headers (allowing `x-serper-key`); POST takes
`{ url, gl, hl, location }` plus the Serper key in an `x-serper-key` header, forwards only those
fields to `https://google.serper.dev/lens` (45s limit), and returns Serper's status and body as
they are, with CORS. The key is never stored, logged or echoed; the function logs nothing.
`lensPost` calls `<supabase url>/functions/v1/lens-proxy` with the anon key as both `apikey` and
`Authorization: Bearer`. A 404 (not deployed) makes it fall back to calling Serper directly for the
rest of the session, so image search is no worse until it's deployed; if that direct call also
fails, the message says there's no function called `lens-proxy`. A 401 says Supabase refused it
(anon key, or JWT verification). **A real browser never sees that 404 or 401 on the call itself**
(user's iPhone 2026-11-30: "Couldn't reach the Lens relay on Supabase (Load failed)"). Supabase's
answer to the CORS preflight for a missing function is a 404 that only allows `authorization,
x-client-info, apikey`, so the POST with `x-serper-key`/`content-type` never goes out and `fetch`
just throws. So after a failed call (not a timeout) `lensRelayProbe` sends a plain `GET`, which
needs no preflight and whose error answer carries `Access-Control-Allow-Origin: *`: 404 = no such
function, 401 = JWT check, 405 = the relay is there (its own answer to a GET), so the message stays
"couldn't reach". Checked live against the project with no interception: POST threw, GET read 404.
**Playwright hides this:** while any `route` is set it answers CORS preflights itself, so a stubbed
404/401 reaches the page. test3 stubs the failure as `route.abort()` on the POST plus a status on
the GET. To check the deployed function from a terminal: `curl -i -X OPTIONS
<supabase url>/functions/v1/lens-proxy` should give 200 with `x-serper-key` in
`access-control-allow-headers`; `{"code":"NOT_FOUND"}` means it isn't deployed under that name.
The handler is exported (`handle`) and `Deno.serve` is only called on Deno, so it was
tested under Node 25's TypeScript support against Serper with an invalid key (403 body passed
through with CORS). **Deploy, once, in the Supabase dashboard:** Edge Functions → Deploy a new
function → Via Editor → name it exactly `lens-proxy` → replace the sample code with the file's
contents → Deploy. No secrets are needed. If the anon key in Settings is a new-style
`sb_publishable_…` key (not a JWT starting `eyJ`), open the function's settings and turn off
"Verify JWT", or every call gets 401. (CLI alternative: `supabase functions deploy lens-proxy`.)

**Not confirmed against a live Serper response.** Serper's Lens docs are behind a login. The
endpoint and `{ url, gl, hl }` request come from third-party integrations' source
(garylab/serper-mcp-server, an n8n node); the response's field names and the credit cost were not
seen. So `serperLens` takes matches from whichever array is there (`organic` expected), steps down
to plainer request bodies on a 400 (above), and the widget shows the credits Serper itself reports
(`data.credits`) after each search. **If image search misbehaves, ask for Settings → "Copy what
Google returned"**: it now includes `lensLog` (the Lens response's keys and raw matches, plus the
fallback search), which is kept apart from `serperLog` because every new check empties that.

The bucket and its policies must be created once in the Supabase SQL editor (the anon key can't):

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('lookup-images', 'lookup-images', true, 2097152, array['image/jpeg'])
on conflict (id) do nothing;

create policy "lookup-images anon upload" on storage.objects
  for insert to anon with check (bucket_id = 'lookup-images');
create policy "lookup-images anon read" on storage.objects
  for select to anon using (bucket_id = 'lookup-images');
create policy "lookup-images anon delete" on storage.objects
  for delete to anon using (bucket_id = 'lookup-images');
```

The read policy is needed for the delete to work, not for viewing (a public bucket serves files
without it). Until the bucket exists the upload fails and the widget says which of the two
(bucket or policies) is missing.

### Change photo (tap the product image)

The image on the Prices card (`#prodImgBtn`) and in the product-detail modal (`#pmImgBtn`) opens
`#photoOverlay`: choose a photo, or paste an image link. A chosen file is shrunk to a JPEG (long
side 1000px, transparency on white) and uploaded to the **same `lookup-images` bucket** as Search
by image, under `products/` (no new SQL needed; that widget only deletes its own upload by name).
A pasted link is only used once it has actually loaded as an image. Either way it's written as
`{ image_url }` on the row. `userPhotoIds` stops a Google image search still in flight from
replacing a hand-picked photo, and `runCheck` keeps an uploaded photo (`isOwnPhoto`) over the
page's `og:image` on a re-check. A pasted link isn't recognised that way, so a later re-check
that scrapes a new `og:image` can replace it.

### Savings card (download button on product rows)

`buildCatalogRow(entry, onOpen, opts)` adds a download button (`.catalog-dl`) when
`opts.download` is set: Catalog, Trip Detail and a client's purchases pass it, the two pickers
don't. It's a sibling of `.catalog-open`, never nested in it, so tapping it can't open the
product modal. It calls `startSaveCard(entry)`, which drives `#saveCardOverlay` (one sheet, five
panes: ask price, choose, loading, message, preview) and builds a 1080x1920 JPG "savings proof" for
the client. Everything is in the `sc*` functions next to the pricing calc.

- "What we charged" is the row's existing `sale_price`. Only when that's
  `null` does the sheet ask "What did you charge?", pre-filled by `scSuggestedPrice` (same
  refund/margin/`SAVE_CAPS` rules as `recalc()`), and it writes `{ sale_price }` back (plus
  `profit`/`total_profit` when `uk_after_tax` is on the row, so the row's profit doesn't go stale).
  A trip's row writes to its `trip_items` row instead, with profit from its FR price at today's
  rate (`saveCardRate`), and the sheet says which trip it's saved to.
- **Market price (rare stock).** For items a client can't buy at RRP (classic flaps, Birkins,
  Goyard) the honest comparison is a reseller's price. `products.market_price` (GBP) and
  `market_price_source` (free text, e.g. "Vestiaire, 12 Nov") hold it. **Client-facing only:
  `recalc()`, `recalcProductModal()`, `SAVE_CAPS` and profit never read it.** It's edited in the
  product-detail modal (`.pm-market`) and saved with its own narrow patch (`saveMarketPrice`),
  never through `buildPmPatch()`: until the columns exist PostgREST rejects any PATCH naming them
  (PGRST204), and that must not break the modal's normal editing; the modal says the SQL is
  missing instead. "Suggest" runs ONE `/shopping` search and lists the listings, the brand's own
  store left out (that's RRP). Nothing is filled until a listing is tapped; tapping a £ listing
  fills price and "Seller, date"; non-£ listings show but can't be picked. SQL, once:
  **The market price is the lowest NEW price on Google Shopping** (user, 2026-12-24, with a
  screenshot of Google's "Sponsored products" for "Goyard Saint Louis PM Bag": "£1,499.99 is the
  lowest as we don't regard used products"). `mktLowestNew(brand, name, token)`: one `/shopping`
  search, `gl gb`, `num 40`, with Google's "new" filter (`tbs: 'mr:1,new:1'`, which Serper accepts
  and echoes back; it isn't strict, pre-owned listings still come back). A listing counts when it's
  in £, `titleIsProduct` (same model and size words), has no pre-owned/pre-loved/used/vintage/renew
  in its title (`MKT_USED_RE`), no limited edition/pre-order/custom/replica (`MKT_ODD_RE`) or
  accessory word (wallet, strap, insert, pouch unless "with pouch"…) the name doesn't have, and
  isn't the brand's own shop. The market price is the cheapest of those **from a seller in Settings
  → Pricing → "Market price: new from"** (`#setMarketSellers`, `localStorage`
  `kickbros_market_sellers`, default "astyla, Crepslocker, Instakicksz, StockX", the four in the
  user's screenshot), because the rest include pre-owned shops that don't say so and sites with
  made-up prices. Live, that search returned 40 listings: u-buy £419, a Japanese second-hand market
  £1,098, Plug Lab £1,480, astyla £1,499.99, StockX £2,528 and up; astyla's other listing of the bag
  said "Authentic Pre-Loved". Serper's answers don't include Google's sponsored row; its Shopping
  results are the nearest thing and had the same £1,499.99. Suggest shows the lowest new first
  ("Lowest new, your sellers"), then the rest, each saying why it doesn't count ("pre-owned", "not
  this item?", "not one of your sellers"); the source it fills is "Google Shopping, lowest new:
  <seller>, <date>" (`mktSourceText`). Logged in `serperLog` ("shopping (lowest new)" and the pick).
  ```sql
  alter table products add column if not exists market_price numeric;
  alter table products add column if not exists market_price_source text;
  ```
- **eBay asking prices (in Suggest).** Each Suggest tap also runs ONE eBay UK search, next to the
  Shopping list (different services, so side by side; Serper's one-at-a-time rule is about
  Serper). The block is labelled "eBay asking prices", never sold prices: eBay's sold data
  (Marketplace Insights) is a restricted API and isn't used. Code: `pmEbaySuggest`, `ebayPick`,
  `ebaySearch` (just below the Shopping code), and `supabase/functions/ebay-search/index.ts`.
  - **The keys never reach the page.** The Edge Function `ebay-search` holds `EBAY_CLIENT_ID` /
    `EBAY_CLIENT_SECRET` as Supabase secrets, gets an application token (client credentials,
    scope `https://api.ebay.com/oauth/api_scope`, kept in memory until 5 minutes before its 7200s
    expiry; a token eBay rejects gets one fresh token and one retry), calls Browse
    `item_summary/search` with `X-EBAY-C-MARKETPLACE-ID: EBAY_GB`, `filter=itemLocationCountry:GB`,
    `limit=50` and one category (`11450` Clothes, Shoes & Accessories, or `281` Jewellery &
    Watches when the brand/name is a jeweller or watchmaker, `EBAY_JEWELLERY_RE`), keeps Buy It Now
    listings only (from each item's own `buyingOptions`: eBay's docs say the `buyingOptions`
    filter doesn't work with a top-level category), and returns only id, title, price, currency,
    postage, condition, image, link, seller feedback score/percentage, location (never the
    seller's name). Errors: 503 `no_keys`, 502 `bad_keys`, 502 `ebay_failed`. A GET answers
    `{ fn, version, keys }` without calling eBay. The app calls it at `<supabase url>/functions/
    v1/ebay-search` with the anon key, like the relay (a failed fetch is followed by a plain GET:
    404 = not deployed, 401 = JWT).
  - **Confirmed from eBay's docs 2026-12-04** (developer.ebay.com, the Browse OpenAPI spec): the
    token call, scope, marketplace header, `itemLocationCountry`, one category id per request,
    `limit` max 200, and the ItemSummary fields used. **Not seen in a live response**: the two
    category ids, and the whole thing end to end (no eBay keys on the machine that built it). The
    function was tested under Node with eBay's API stubbed.
  - **Query** (`ebayQuery`): accent-free brand + up to 6 words of the cleaned name, without the
    brand's words, filler, "bag/shoes/trainers"-type words (eBay needs every word in a title:
    "Hermes Birkin 30 Togo" has no "bag") and "Saint/St" (Goyard is listed both ways). French words
    are read as English (`EBAY_FR_EN`). The product code is NOT added to the query (eBay ANDs every
    word, and resellers rarely type the code); it's used for ranking instead.
  - **Cleaning** (`ebayPick`): GBP with a price, item located in GB; seller feedback score above
    0 (0 or missing is dropped); no title with dust bag, box only, receipt, strap only, charm,
    inspired, style, replica, dupe, for parts, empty or packaging, unless that word is in the
    product's own name (a bag charm is a charm); then the title must have the product code, or at
    least half the name's words AND the same size words AND every word with a digit (so a "St
    Louis GM" isn't counted for a PM, nor a "Birkin 35" for a 30). No price-outlier filter (product
    instruction). Best match first (code, then share of name words, then eBay's order), 6 shown.
    Fewer than 3 left: "Not enough eBay listings to be useful".
  - **Median**: of the ticked listings' item prices, postage left out; an even count takes the
    mean of the middle two; rounded to the pound; shown big as "eBay median: £1,640". Each listing
    (photo, title, price, condition, "eBay ↗" in a new tab) can be unticked and the median
    recalculates; under 3 ticked, no median. **"Use median"** fills Market price and sets the
    source to "eBay median, <date>" (`todayShort`); nothing is filled until it's tapped.
  - **One eBay call per tap, cached 24h per product** in `localStorage` (`kickbros_ebay_cache`,
    keyed by row id, holding the query and up to 12 cleaned listings; a renamed product searches
    again). `ebayLog` (what was sent, what came back, what the filters dropped) is included in
    "Copy what Google returned".
  - **Setup, once** (the user's own accounts; nothing secret goes in the repo):
    1. developer.ebay.com → Join (free) and sign in; wait for the account to be approved.
    2. Hi, <name> → Application Keysets → create a keyset, then use its **Production** column.
       eBay asks how the app handles "Marketplace account deletion" notifications before the
       production keys work: the app keeps no eBay user data (no seller names), so choose the
       option that says you don't persist eBay user data.
    3. Copy the Production **App ID (Client ID)** and **Cert ID (Client Secret)**.
    4. Supabase dashboard → Edge Functions → Secrets: add `EBAY_CLIENT_ID` and
       `EBAY_CLIENT_SECRET` with those values.
    5. Edge Functions → Deploy a new function → Via Editor → name it exactly `ebay-search` →
       replace the sample with `supabase/functions/ebay-search/index.ts` → Deploy. In its settings
       turn off "Verify JWT" if the anon key in Settings starts `sb_publishable_` (an `eyJ…` key
       works either way). CLI: `supabase secrets set EBAY_CLIENT_ID=… EBAY_CLIENT_SECRET=…` then
       `supabase functions deploy ebay-search`.
    6. Check: opening `<supabase url>/functions/v1/ebay-search` in a browser should show
       `{"fn":"ebay-search","version":1,"keys":true}` (with JWT checking on it says 401 instead).
- **Choose pane, before every card:** compare against `UK RRP` or `Market price` (each disabled
  with a note when the row lacks it; Market is the default when it exists) and the currency
  (GBP/EUR/AED/USD, remembered per device in `localStorage` `kickbros_card_currency`).
- **Currency.** `scRate` fetches today's GBP→EUR or GBP→USD from Frankfurter. Frankfurter (ECB)
  has no AED, confirmed live (`not found`), so AED = USD × 3.6725 (`AED_PER_USD`, the dirham's
  dollar peg). A failed fetch shows an error on the choose pane and builds nothing: a card with a
  made-up rate must never exist. GBP needs no fetch.
- **Whole units everywhere** (user instruction, replacing an earlier ".00 or .99" rule — no .99
  prices): `scCardPrice` rounds `sale_price` to the nearest pound (810.50 → £811), then each figure
  is converted and rounded to a whole unit. Display only, the row isn't changed. Format is
  `scFmt`: `£1,450`, `€1,690`, `AED 6,700`, `$1,830`.
- **Saved = comparison price − KickBros price, both as shown, per item** (quantity is ignored), so
  the card adds up. A saving of zero or less shows a message and builds nothing; the ask pane
  refuses a price at or above the higher of UK RRP / market price without saving it. The card never
  mentions VAT, détaxe, where a price came from, or a reseller's name (`market_price_source` is
  internal only).
- **Drawn by hand on a `<canvas>` (`scDraw`), not a DOM screenshot.** The card's height follows its
  contents (name is 1 to 3 lines, `scWrapText` adds the "…") and it's centred vertically; three
  lines still fit inside 1920. Fonts are Inter (already loaded by the page); `document.fonts.load`
  for each weight used plus `fonts.ready` are awaited first, or the first card of a session is
  drawn in a fallback font.
- **A photo without CORS headers taints the canvas and `toBlob()` throws.** `scLoadProductImage`
  loads with `crossOrigin = "anonymous"`, checks it can really be read back (`scReadable`, on a
  throwaway 1px canvas), and otherwise retries through `https://images.weserv.nl/?url=`. Confirmed
  live that a no-CORS image fails the first step and comes back usable through the proxy. Don't add
  `output=jpg` to the proxy URL: it flattens transparent PNGs onto black (seen in testing). If both
  fail, the card uses a placeholder tile and the preview says so. **Playwright's `route.fulfill`
  adds CORS headers by itself**, so a stubbed image can't test this path; use a real URL.
- **Background colour** is the photo's dominant hue (`scDominantColor`: 24 hue bins over a 48px
  copy, skipping near-white, near-black and grey pixels, since most product shots are mostly white),
  at a fixed lightness so it's never too bright. A photo with nothing colourful in it (black bag
  on white), or no photo, falls back to the brand blue (`SC_FALLBACK_HUE`).
- **The logo** is the page's already-embedded `#splashLogo` data URI (`logo-WHITE-cropped.png`),
  not the file: a data URI is always canvas-safe, while a relative file isn't when the app runs
  from `file://`. `scWhiteLogo` forces it to pure white. If the splash markup is ever removed, the
  card falls back to a "KICKBROS" text wordmark.
- **Download** uses `navigator.share({ files })` only on touch devices (`pointer: coarse`) that
  support it, so a phone gets "Save Image"; desktop browsers also report file sharing as supported
  but should just download. A cancelled share does nothing; a failed one falls back to a download.
- `saveCardRun` is bumped on every open and close; a build checks it before showing anything, so
  a slow image load can't put one product's card into a sheet reopened for another.

### Clients (Supabase `clients` / `client_requests` tables, plus `products.client_id`)

All three are created by **`migration/clients.sql`**, run once in the Supabase SQL editor (the
anon key can't run DDL). It's re-runnable (`if not exists`, policies and foreign keys added only
when missing). **They had never been created on the live database** (found 2026-12-18: running
`trip_items.sql` failed with `relation "clients" does not exist`), so the Clients tab had been
silently empty. Compared with the SQL that used to be here: `client_requests.linked_product_id`,
`products.client_id` and `clients.referred_by` are `on delete set null` (deleting a catalog
product that a request points at used to fail on the foreign key), plus indexes on `client_id`.

**Nothing else depends on it.** `trip_items.sql` and `trip_missed_orders.sql` create `client_id`
as a plain uuid and add its foreign key to `clients` only when that table exists; `clients.sql`
adds those two keys when the trip tables exist, so either order ends linked. `trip_items.sql`'s
copy step reads a product's client as `(to_jsonb(p) ->> 'client_id')::uuid`, which is null when
`products` has no `client_id` column. The app never joins through these keys (no embedded
selects), so a missing key changes nothing on screen. Tested on PGlite both ways round.

Until the tables exist, `loadClients()` sets `clientsTableMissing` (`isMissingTableError`) and the
Clients tab shows the SQL (`#clientsSetup`, `buildSqlSetupNote`, `CLIENTS_SQL_URLS`) instead of
"No clients yet". Lookbooks, above it, don't need these tables.

"Gone quiet" (`isGoneQuiet`) is computed purely from `last_contact_at` being unset or more than
60 days old — never from `last_contact_at` vs a purchase date, since there's no real WhatsApp
integration to detect actual contact automatically; "Mark contacted today" just bumps
`last_contact_at` to `now()`. The "Sort: Last purchase" toggle in the Clients tab is a separate
signal (`loadClientLastPurchaseMap`, the max `products.created_at` per `client_id`) from gone-
quiet on purpose — a client who bought recently but hasn't been messaged since can still show
both "Last purchase: 2 days ago" and the "Gone quiet" badge at the same time.

Duplicate-client detection (`findDuplicateClients`, run when "Add client" is tapped) flags either
an exact same WhatsApp number (digits-only comparison) or a near-identical name (plain
Levenshtein distance ≤ 2, only for names longer than 4 characters so short names like "Jo"/"Jon"
don't false-positive on every other short name) — same pattern as the duplicate-catalog-entry
problem `findExistingBySku` already solves for products. It doesn't block creation, just warns
once (`newClientHasDupeWarning`) and requires a second tap of "Add anyway" to actually insert.

The client picker (`#clientPickerOverlay`, `openClientPicker(mode)`) is shared by two unrelated
flows — linking a product to a client from the product-detail modal (`mode: 'productLink'`) and
setting a client's own referrer (`mode: 'referredBy'`) — rather than building two near-identical
modals. Its "+ Add new client" shortcut opens the same `#newClientOverlay` used everywhere else;
`pendingNewClientMode` remembers which of the two flows triggered it so the newly-created client
gets linked/set-as-referrer immediately instead of just landing on its own profile.

`clients.stats` (shoe size, preferred brands, etc.) is deliberately free-form — a plain key/value
list (`#statsOverlay`) backed straight by the jsonb column, no fixed schema, since the whole
point is not having to add a new column every time a new kind of detail comes up.

A client's purchase history (`loadClientProducts`) is their `trip_items` rows (each with that
trip's figures) plus any product linked to them straight from the catalog that isn't one of those
items; "last purchase" (`loadClientLastPurchaseMap`) reads both too. Linking a client in the
product sheet sets `trip_items.client_id` for a trip's row, `products.client_id` otherwise
(`pmSaveClient`).

A client's purchase history reuses `buildCatalogRow` (same as Catalog/Trip Detail) rather than a
bespoke renderer — this also means the privacy-blur toggle and `.trip-net-pos`/`.trip-net-neg`
profit coloring apply there for free. The trip label a row belongs to isn't part of
`buildCatalogRow` itself (see above) — `renderClientPurchases` appends it to the row's
`.catalog-sub` afterwards.

### Lookbooks (Clients tab, Supabase `lookbooks`)

A PDF of products and our prices to send clients who aren't sure what they want (user request
2026-12-18: instead of bulk WhatsApp messages; no client needs to be picked; reference was an LV
lookbook). Code: the `lb*` functions just before the `#setup=` handling at the end of the script.
- **Where**: one "Lookbooks" row at the top of the Clients tab (`#lbEntry`, saying how many and
  when the last was edited; `renderClients` calls `lbRenderBooks`). It opens the lookbooks page,
  `#lookbooksView` (`lbOpenList`: every lookbook, newest first, and "+ New"; user, 2026-12-26: the
  recent ones were shown on the Clients tab before). A lookbook opens in `#lookbookView`, whose
  "← Lookbooks" (and Delete) go back to that page. Both are views like `#clientDetailView` (not in
  `views`, shown by `lbShowView(id)`; `switchTab`, `openTripDetail`, `openPlanTrip` and
  `openClientDetail` remove their `active` and call `lbLeave()`, which saves anything waiting).
- **The PDF**: A4 portrait, each page drawn on a 1240x1754 canvas (150 dpi), saved as JPEG 88% and
  written into a PDF by hand (`lbBuildPdf`: one DCTDecode image per page, xref with byte offsets;
  checked by parsing the output). White pages, the black vector logo-with-text (`MP_LOGO_PATH`, the
  Marketplace's) centred at the top of every page (user instruction). Cover: title (Inter 300,
  uppercase, letter-spaced, shrinks to fit 3 lines), "LOOKBOOK" (left out when the title says it),
  optional subtitle. Section page: a title. Product page: the photo contained in a 1000x1000 box,
  then brand, name (2 lines at most), our price; no photo (or one that won't load) puts the words
  mid-page and the message says which. Optional footer line on every page. **Never a saving, RRP,
  profit or source.**
- **Products per page** (user request 2026-12-24, `book.per`, 1 to 6, `#lbPerSeg`): 1 is the page
  above (`lbDrawOne`, unchanged); 2 one above the other; 3-4 two across, two down; 5-6 two across,
  three down (`LB_GRID`, `lbDrawGrid`: smaller words, each photo contained in its cell and set on
  its bottom so the words sit just under it; a short last row is centred; no photo = the words in
  the middle of the cell). `lbPages` groups them: a section page is still a page of its own, and
  the products after it start a new page. The page count in the editor and the PDF follow it.
- **Client pricing** (same request, `book.client`, `#lbClient`; since 2026-12-27 also the card's and
  the product sheet's "Client price", one function, `clientPriceFor`): the PDF shows our price + 5%,
  to the nearest £5 (`ctRound5`). **Any product with a market price is 10% under it instead**
  (user, 2026-12-27: "regardless of brand"; before that only the market brands below). **Goyard,
  Chanel and Hermès** (`LB_MARKET_BRANDS`; the brand, or the name when a custom product has no
  brand) are the market brands: the ones whose market price is looked up on Google Shopping and
  that say "no market price yet" without one, "like on the content". **Not Chanel or Hermès shoes** (user, 2026-12-26; `LB_MARKET_NO_SHOES`,
  `lbIsShoe`): a whole word of the name in `LB_SHOE_WORDS` (shoe, sandal, slingback, pumps,
  ballet, flats, escarpins, ballerines, baskets… plus Hermès' Oran, Oasis, Chypre, Izmir and
  Bouncing) makes it our price + 5%; "flat" and "basket" alone don't (a flat card holder, a basket
  bag). Goyard has no shoe exception. The market price is
  `market_price` on the page, refreshed from the catalog product's (every page, any brand) whenever
  the lookbook opens or the PDF is made; a market-brand page with none that was never looked up gets `mktLowestNew` (Google
  Shopping, lowest new from your sellers, one search at a time, `lbFillMarket`), saved to the page
  and to the catalog product when it has none (never replacing one). With no market price it's
  our price + 5% and the row and the PDF message say so; "Find … on Google Shopping" searches
  again on purpose. The page sheet shows the market price (any product, client pricing on) with
  where it came from (`market_from`) and a Google Shopping button; a typed one is saved to the
  catalog too ("Lookbook, <date>"). So the market price is the one thing a lookbook writes to
  `products`; everything else on a page is still a snapshot. Rows say "Client £1,350 · 10% under
  market £1,500 · our £1,185", warn "under our price" and "no market price yet"; messages count the
  products at market ("3 products have a market price, so they're 10% under it") and name the
  brands of those missing one (`lbMarketBrandsText`). The list is fixed in code:
  the Content setting "Compare with market price" isn't used here. Tested (`lbshoe`, 17 checks:
  bags, a ring and a card holder at market; ballet flats, slingback pumps, Oran, Oasis by name,
  escarpins, a Bouncing sneaker at + 5%; the sheet's market field following the name).
- **Settings are stored** in `lookbooks.settings` (jsonb `{ per, client }`, added to
  `migration/lookbooks.sql`, re-runnable). Until that column exists (`lbSettingsCol`, from a read
  or a PGRST204 on save, `lbUpsert` then saves without it) they're kept on the device
  (`localStorage` `kickbros_lookbook_settings`, by id) and the editor shows the SQL. Letter spacing is drawn character by character (`lbDrawText`), since canvas
  `letterSpacing` isn't in every Safari. Inter 300 was added to the Google Fonts link for it; the
  weights used are awaited with `document.fonts.load` first.
- **Prices**: stored per page in GBP, whole pounds; `null` prints "Price on request". From the
  catalog (`lbCatalogPrice`): `sale_price`, else `scSuggestedPrice` at today's rate (normal pricing
  with the SAVE_CAPS floor), else none. The PDF converts with `scRate` (GBP/EUR/USD/AED, AED by the
  USD peg) and `scFmt` (whole units); no rate means no PDF, never a guessed one.
- **Pages are snapshots** (`items` jsonb: `{ type: 'product', src: 'catalog' | 'custom',
  product_id, brand, name, price, price_from: 'sale' | 'suggested' | 'typed', image_url }` or
  `{ type: 'section', title }`). Editing one never writes to `products`. "From catalog" is a
  multi-select picker (`#lbPickOverlay`); products already in the lookbook are greyed. A custom
  product's photo goes through the Change photo sheet (`openPhotoSheet`), so it's uploaded to the
  `lookup-images` bucket under `products/` (no new SQL) or taken from a pasted link.
- **Saving**: debounced 600ms (`lbQueueSave`), upsert on `id` (made by the app with
  `crypto.randomUUID`). Any change clears the PDF already made, so an out-of-date one can't be sent.
  Until `migration/lookbooks.sql` is run (or with no Supabase, or Supabase unreachable) lookbooks
  are kept in `localStorage` `kickbros_lookbooks` with a setup note; `lbLoad` moves them into the
  table the next time it can (a newer device copy wins). Photos pasted as links are fine there; a
  photo file needs Supabase. In the nightly backup and Settings' backups.
- **Share PDF** (`navigator.share` with the file, shown only where `canShare` accepts it, i.e. the
  phone) and **Download PDF**; file name `KickBros Lookbook - <title>.pdf`. Delete asks first.
- **Settings tested** (2026-12-24, headless, fake Supabase, synthetic catalog, Google Shopping
  stubbed with a saved answer; 66 checks): 1 to 6 per page (page counts, photo positions, short
  rows centred, pages looked at), client prices (+5% to £5, Goyard from the catalog's market price
  and from Google Shopping, saved to the catalog only when empty, typed, none found, the Find
  button, one search at a time, none with client pricing off), the PDF's prices in £ and €, the
  table without the settings column (kept on the device, SQL shown) and with it, no table at all,
  delete; the SQL on PGlite (fresh, and an old table keeping its rows).
- **Tested** (2026-12-18, headless, fake Supabase, made-up catalog and photos): table missing then
  created (device copy moved in), catalog multi-add with sale/suggested/no price, custom product
  with an uploaded photo, section page reordered, a broken photo, edits not touching the catalog,
  PDF in £ and €, rate down refusing, reload, remove, delete, no Supabase at all; the SQL on PGlite
  (re-runnable, bad currency refused). The PDF's pages were looked at; not yet opened on an iPhone.

### Trip items (Supabase `trip_items`): each trip keeps its own copy of each item

**Why** (user report 2026-12-17: "items disappearing from old trips", "a price I put on one trip
shouldn't change the catalog"). Read from the code, three causes:
1. **`loadCatalog` only loaded the newest 300 products** (`.limit(300)`), and Trip Detail, the
   Trips list and the pickers all filtered that list. Once the catalog passed 300 rows, the oldest
   trips' items (the Excel imports first) silently vanished from their trips. Hidden, not deleted.
   It now pages through every row; trip screens query their own rows server-side.
2. **One `products` row held both the product and its one trip** (`trip_label`). A re-check of the
   same product (`findExistingBySku`) updates that row, prices included, and `renderCard` resets
   `saleOverridden`, so `recalc()` also overwrote the recorded sale price and profit with a fresh
   suggestion. "Add to trip" and "From catalog" then re-tagged it, taking it off the old trip.
   "Remove from trip" set `trip_label: null`.
3. **Opening a product in the sheet saved it** at today's rate (see Product-detail modal).

**Now** a trip's items are `trip_items` rows: `trip_label`, `product_id` (references `products`,
`on delete set null`), `product_name`/`brand` (a snapshot, so a trip still shows an item whose
product was deleted from the catalog), `fr_price`, `uk_price`, `sale_price`, `quantity`, `status`
(stock/sold), `client_id`, `notes`, `profit`, `total_profit`. The catalog (`products`) is the
product library: latest prices, name, photo, links; a re-check updates only that. The same product
can be on several trips, each with its own figures. Code: the block after `findExistingBySku`
(`tripItemsStatus`, `loadTripEntries`, `tripItemView`, `addTripItem`/`updateTripItem`/
`deleteTripItem`, `tripItemFromProduct`).
- **Adding**: "Add to trip →" on the card (paste a link) inserts the card's figures (it saves the
  catalog row first); if the product is already on that trip it asks for a second tap. "From
  catalog" inserts the product's catalog prices (quantity 1) and hides products already on the trip.
- **Editing** in the product sheet changes only that trip's row. **"Remove from trip"** asks, then
  deletes that row; the product stays. Deleting a product from the catalog keeps its trip rows.
- **Reads**: Trip Detail (`renderTripDetail`, `tripDetailEntries`), the Trips list/calendar
  (`loadTripSummaryRows`), Catalog search by trip name (`catalogTripLabels`), client history, the
  savings card, Perfect conditions.
- **Until `migration/trip_items.sql` is run** (`tripItemsStatus() === 'missing'`): trips are read the
  old way (`products.trip_label`, every row), read-only. Trip Detail shows the SQL with Copy / Open
  the SQL editor (`buildSqlSetupNote`), and both add buttons are disabled, since the old add is what
  moved items between trips. `products.trip_label` is kept, not dropped, until the user has checked.
- **Migration** (`migration/trip_items.sql`, run a step at a time): 1 creates the table, 2 is a
  read-only dry run (per trip: items/sold/revenue/profit now vs after the copy, and how many of each
  trip's items the 300 limit was hiding), 3 copies every product with a `trip_label` (status other
  than sold becomes stock; skips anything already copied), 4 checks the copy. Tested on PGlite
  (Postgres 17 in WASM) with 320 made-up products: dry run and check agree, re-running copies
  nothing twice, deleting a product leaves its trip row with its name.
- **Recovering** (`migration/compare_trips.py`, laptop, never committed data): reads
  `Personal Shopping.xlsx` with `import_trips.py`'s own rules and compares each Excel trip with
  Supabase (trip_items, or products.trip_label before the SQL). It lists items missing from their
  trip (and where they are now: another trip, no trip, or gone from the catalog), items whose
  figures differ, and which were only hidden by the 300 limit; saves a numbered list to
  `~/.kickbros-restore/plan.json`; and `--restore 3,7` (or `all-missing`) writes only those, after
  a typed "yes", into `trip_items` (needs the table). Same-name items on one trip (four "Goyard
  Toiletry Bag") are paired identical-figures first. Tested against the real Excel file with a
  made-up Supabase (one item moved, one deleted, one repriced, one untagged: all four found, restore
  makes the trip match Excel). Not run against the live database: no keys on the machine that built it.
- **Excel totals per trip (the real tables, corrected 2026-12-26)**: JAN 2025 10 items £11,835 /
  £578.21 profit; MAY 2025 4 £2,946 / £254.63; FEB 2026 11 (6 sold) £11,181.22 / £925.96; JUNE 2025
  12 £11,685 / £744.47; JULY 2025 10 £12,871.10 / £1,156.23; DECEMBER 2025 12 £13,248 / £1,400.55;
  JANUARY 2026 6 £11,161.22 / £905.96; "1st time" 4 £4,170 / £223.13; "SALES MISSED PARIS MID JULY
  202" 12 missed sales. The figures written here before (JAN 2025 25 items £28,823 / £1,875.45, 14
  missed sales) counted what-if tables: see below.
- **What was actually wrong (found 2026-12-26 against the live database**, user: "items randomly
  got removed, my profit looks way less, I only used this software so there's no backing"):
  - **`import_trips.py` imported a what-if table as sales.** It looked only three rows above a
    table for its heading, and PARIS JAN 2025's "What I could've gotten" is ten rows up, above an
    expenses block; the missed-sales sheet's second table says "REALISTIC" in its header row. So
    JAN 2025 got 25 rows (10 real + 15 what-if). Later 12 of them were deleted from the catalog
    (one of each name was kept, so it looks like a duplicate clean-up, possibly the old "remove
    from trip", which deleted the product until 2026-11-11), leaving 13: a mix that showed £947
    profit for a £578 trip. The parser now reads every text cell from the previous table down to
    the header (`SKIP_MARKERS` has "realistic" too).
  - **PARIS MAY 2025 was never imported**: it wasn't in `TRIP_SHEETS`. Added.
  - **The old "From catalog" moved sold items off their trip**: FEB 2026's sold Navy Cisalpin
    (£2,920, £352.86 profit) is the product now on PARIS 1ST DEC (edited to £2,840 for that sale);
    SALES MISSED's St Louis and Capetein went to 14TH DEC and PARIS NOVEMBER 2026 the same way.
  - DEC 2025 lost its Loro Piana Weekend Walk ×2 and one Prada Cups Grey; "1st time" had its
    Chanel sale price and Dior B30 quantity overwritten by a re-check; many Excel rows had profit
    re-saved at a later exchange rate by the old open-the-sheet bug (all higher than Excel).
  - `trip_items` was filled on 2026-12-18 at 22:41 (every row's `updated_at`), so it copied all of
    the above as it was. Nothing has gone missing since: `trip_items` matched `products.trip_label`
    row for row on 2026-12-26, and no trip item had been added, changed or removed after the copy.
  - **`migration/fix_excel_trips.py`** makes each Excel trip match its real table, matching by
    figures (FR, UK, sale, quantity) so renamed rows match (`M44875` → "Pochette Métis Monogram"),
    taking off only rows that match a what-if table, leaving anything else alone, and noting on
    each restored row where it came from. Dry run by default; `--apply` saves every trip item and an
    undo file in `~/.kickbros-restore` first. On 2026-12-26 it found 12 to add, 17 to fix, 5 to take
    off, and was applied the same day (user approved; undo file `trips-fix-2026-12-26-195824.json`).
    Checked after: `compare_trips.py` gives 0 missing, 0 different, every Excel trip's items,
    revenue and profit equal to its real table; `trip_items` went from 229 to 236 rows. `compare_trips.py` now matches by figures too (renamed rows aren't "missing").
  - App-only trips (from PARIS NOVEMBER 2026) have no Excel to check against. Leads from the data,
    for the user to confirm: a Loro Piana Week End Walk sneaker checked 17 Nov and marked sold but
    on no trip; Hermès Bouncing (H242212Zv02, first checked 16 Nov) and Berluti Shadow (S6738-001,
    18 Nov) now on 14TH DEC; a Hermès Bouncing (H2710QGZvAB, 1 Dec) on Paris December 2026; and two
    PARIS 1ST DEC items still "Stock" (not counted in profit).
- Tested headless (2026-12-17) with a fake Supabase: 350 products with the old trip past the 300
  newest (all 20 shown, both modes), per-trip edits leaving the other trip and the catalog alone,
  no writes on open, status/notes/client per trip, remove with confirm, From catalog, the savings
  card, a deleted product still on its trip by name, client history, and paste-a-link for two
  trips (the first keeps its prices).

### Trip history (`trip_items_history`; Trip Detail → History) and Download this trip

**Why** (user, 2026-12-26): items had gone missing from trips with nothing to check them against.
- **`migration/trip_history.sql`** (run once, re-runnable): a trigger on `trip_items` writes every
  insert, real update (a save that only touched `updated_at` isn't one) and delete to
  `trip_items_history` (`action` add/edit/remove, `old_row`/`new_row` as jsonb, `at`), plus a
  one-time `snapshot` of every item when it's run. The table only has a read policy: the trigger
  (security definer) is the only writer, so the app can't skip, change or delete the record.
  Tested on PGlite as the anon role: re-run, snapshot once, add/edit/remove logged, an
  `updated_at`-only save not logged, anon insert refused, update/delete change nothing, a removed
  row re-inserted from `old_row`.
- **History sheet** (`#tripHistoryOverlay`, `openTripHistory`/`renderTripHistory`, the `th*`
  functions after Perfect conditions): the trip's changes newest first, by day, each with what
  changed (`Sale price: £999.93 → £1,050.00`, figures `.trip-figure` so the eye blurs them).
  "Put it back" on a removal re-inserts the old row (same id; a deleted product or client link is
  dropped and retried); "Change back" on an item's latest edit patches the old values back. Both
  are themselves recorded. The footer says when the record starts and how many items the trip had.
- **Before the SQL is run** the sheet shows it (`buildSqlSetupNote`), and "Remove from trip" still
  keeps the removed row on the device (`localStorage` `kickbros_removed_trip_items`, last 200,
  `rememberRemovedItem`), listed as "Removed on this device" with "Put it back".
- **Download this trip (Excel)** (`#tripDownloadBtn`, `downloadTripXlsx`): Items (each item with
  this trip's own figures, client, notes, links), Summary (the totals Trip Detail shows, expenses,
  net) and History (once set up), built with `backupXlsxBlob` on the device.
- `trip_items_history` is in `BACKUP_TABLES` and the nightly backup.
- Tested headless (2026-12-26, fake Supabase with a fake trigger, 33 checks): the setup note,
  remove → device copy → Put it back (same id, figures and product), the download's sheets and
  totals against Trip Detail; with the table: an edit and a removal recorded and listed, another
  trip's rows left out, Change back, Put it back, "Back on the trip.", the blur, the PC layout.

### Backups

- **Nightly** (`.github/workflows/backup.yml`, 02:30 UTC, also run by hand from the Actions tab):
  `scripts/backup_db.py` (stdlib Python) reads every table in `TABLES` (same list as the app's
  `BACKUP_TABLES`; a table that isn't set up is skipped and listed) with the **service key**, and
  uploads one gzipped JSON, `db/YYYY-MM-DD.json.gz`, to the **private** Storage bucket `backups`
  (no policies, so the anon key can't see it), then deletes files older than 30 days except the
  first of each month, which is kept for good (since 2026-12-26). **The repo is
  public, and so are its Actions logs**: the script prints table names, row counts and the size,
  never a row, key or URL, and nothing is a workflow artifact or a repo file. A failed table or
  upload fails the run (GitHub emails the owner). Tested against a fake Supabase (2,500-row paging,
  a table with no `id` column, missing tables, pruning). Note: GitHub turns scheduled workflows off
  after 60 days without a commit; re-enable it from the Actions tab if that happens.
- **Setup, once**: run `migration/backups.sql` (the bucket, private, 50 MB a file); then GitHub
  repo → Settings → Secrets and variables → Actions → New repository secret
  `SUPABASE_SERVICE_KEY` = Supabase → Project Settings → API Keys → the `service_role` key (or a
  new `sb_secret_…` key). `SUPABASE_URL` is already a secret (scan-trips uses it). Never put the
  service key in the app or Settings: it bypasses every policy.
- **Settings → Backups**: "Download backup now" (one JSON: `{ exported_at, tables, missing_tables,
  failed_tables }`) and "Download as Excel (.xlsx)" (a sheet per table, written by hand with JSZip:
  inline strings, objects as JSON, cells over 32,000 characters cut with a note), read with this
  device's anon key; the two share one read for 5 minutes. Tested headless: 1,205 rows paged, the
  .xlsx opens in openpyxl with `<`, `&` and quotes intact.
- **Supabase's own backups** (docs, 2026-11-12): Free projects have none; Pro keeps 7 days of daily
  backups, Team 14, Enterprise 30; point-in-time recovery is a paid add-on on Pro and up. The
  project's 1 GB/500 MB limits mentioned elsewhere are the Free plan's, so there was nothing to
  restore from; check Database → Backups in the dashboard to be sure.
- **Restoring from a backup** is by hand and only when asked: download the file, `gunzip`, rows are
  under `tables`.

### Trips tab (`trips` table plus trip_items; see "Trip items")

There's no per-check "trip label" input on the Prices card (removed — not every check is for a
trip). A trip is any `trip_label` value that is *either* (a) present as a row in its own
`trips` table — i.e. deliberately created via the "New trip" modal — *or* (b) a value already
on some catalog row that matches `TRIP_LABEL_RE` (`/^paris\s+[a-z]+\s+\d{4}$/i`, e.g.
`"PARIS JAN 2025"`), which is how the old Excel-imported trips show up despite never having a
`trips` row of their own. Older one-off labels that don't fit either path (`"1st time"`,
`"SALES MISSED PARIS MID JULY 202"`, `"Sheet1 (legacy)"`) still show up fine in Catalog
search/filter, they just aren't treated as a trip. `renderTrips()` unions both sources before
rendering the list.

Revenue and profit (on the Trip Detail page) are computed client-side from the trip's items
(`trip_items`, or products with that `trip_label` before the SQL), summing only rows with
`status === 'sold'` (stock hasn't sold
yet, a missed sale made nothing) — `revenue` is `sale_price * quantity`, `profit` prefers
`total_profit` and falls back to `profit * quantity` when it's null (older imported rows may not
have `total_profit` populated).

Flight and hotel cost are trip-level, not per-product, so they live in their own `trips` table
(`trip_label` primary key, `flight_cost`, `hotel_cost`) rather than as columns on `products` —
see `loadTripCosts`/`saveTripCost`. **This table does not exist by default and must be created
manually in the Supabase SQL editor** (the anon key can't run DDL):

```sql
create table trips (
  trip_label text primary key,
  flight_cost numeric default 0,
  hotel_cost numeric default 0,
  updated_at timestamptz default now()
);
alter table trips enable row level security;
create policy "allow all" on trips for all using (true) with check (true);
```

Until that table exists: `loadTripCosts` fails closed (logs the error, returns `{}`) so
Excel-imported trips still render with revenue/profit and just a blank cost field; "New trip"
surfaces the failure via `alert()` and deliberately leaves its modal open so the user can retry
once the table exists, rather than silently discarding what they typed.

**Trip Detail** (`#tripDetailView`, opened via `openTripDetail(label)` from the Trips list, the
home trip widget, or right after "Create trip" saves) is a separate screen from the four
bottom-tab views — it's not in the `views` map that `switchTab` cycles through, so `switchTab`
explicitly removes its `active` class on every tab change to make sure it doesn't linger on top
of whichever tab was actually selected. The reverse applies too: `openTripDetail` removes
`active` from `#planTripView`/`#clientDetailView`, since "Use this trip" → Create trip opens a
trip from Plan next trip, and that screen used to stay up underneath. "Create trip" waits for its
upsert and only navigates on success (an error `alert()`s and leaves the modal open), and Trip
Detail re-reads the row rather than trusting the form, so it shows what was actually saved.

Its layout (`.td-*` classes): "‹ Trips" with the privacy eye (`#tripEyeBtn`) top right, a dark
hero card in the Home widget's style (`renderTripDetailHero`: countdown, then "Active Paris Trip"
with a `tripDayLabel` chip ("DAY 2 OF 3", or "TODAY" for a one-day trip), PAST TRIP or NO DATES
YET, from the same London-date helpers; dates and nights; the raw label small in
`#tripDetailTitle`), a net-profit card plus Items/Revenue/Profit tiles in `#tripDetailStats`, an
Expenses row showing only flight + hotel combined until tapped (`setExpensesOpen`), an "Edit trip
details" button, then the products. The dates are already in the hero, so the start/end/flight/
hotel inputs live only in the `#tripEditOverlay` sheet (same ids and `change` handlers as before;
closing it blurs the focused field so its `change` still fires). Every figure, Items included,
keeps `.trip-figure`, so the privacy blur (`body.hide-sensitive`) covers them, and while hidden
`.trip-net-pos`/`.trip-net-neg` lose their colour everywhere, since green/red would give away
whether a hidden profit is up or down. "New product" in the top bar only shows on Prices, the
only screen whose search bar it reopens.
From here you can add products two ways:
- **"+ Paste a link"** reveals an inline URL input reusing `startCheckFromUrl()` — the same
  brand-detection/scrape logic as the main dock's checkBtn (factored out into that shared
  function for exactly this reuse). Before calling it, `current.tripLabel` is set to the open
  trip's label and the app switches to the Prices tab to show the resulting card — the card
  itself doesn't change layout, it just gains a visible "Add to trip →" button
  (`#tripAddRow`/`#addToTripBtn`, toggled in `renderCard()` off `!!current.tripLabel`) that,
  when clicked, adds the card's figures to the trip as a `trip_items` row (see "Trip items") and
  returns to Trip Detail. `current.tripLabel` is cleared (a) on that click, (b) by `switchTab()` whenever the
  target isn't `'prices'`, and (c) at the top of `reopenCatalogEntry()` — opening an
  *existing* item from anywhere should never be mistaken for "currently adding to a trip".
- **"+ From catalog"** opens a picker (`#catalogPickerOverlay`) listing catalog products not
  already on this trip; tapping one adds a `trip_items` row with its catalog prices, no card
  involved.

The product card's "Your sale price" field (`#saleVal`) is a plain editable `<input>`, not a
computed-only span — this is deliberate, since a trip is where the *actual* final sale price
gets recorded, not just the calculator's suggestion. `recalc()` keeps writing the freshly
suggested price into it on every input change **until the user types into it themselves**
(tracked by the module-level `saleOverridden` flag, reset to `false` on every fresh
`renderCard()` call); once overridden, `profitSale`/`totalProfit`/the "vs UK RRP" discount all
switch to using that typed figure instead of the theoretical one, and so does the client price
(typed sale + 5%; see "Pricing engine"). Reopening an existing entry via
`reopenCatalogEntry()` treats its stored `sale_price` the same way — pre-fills it and marks it
overridden — so revisiting an item to fix its FR/UK RRP never silently nudges an
already-recorded sale price.

### Perfect conditions (Trip Detail, `#perfectOverlay`)

"What the trip made against what it could have made." A button under "Edit trip details" opens a
sheet: a summary ("Made £X · could have made £Y · gap £Z", profit before flight and hotel, plus
revenue the same way, and one headline line like "£1,100 lost to out of stock, all Goyard"), gap
by reason and gap by brand (bars, each saying "N orders, mostly/all …"), the missed orders, then
Actual (the trip's sold items, from `tripDetailEntries`, so trip_items or the old products rows).
Code: the `pc*`/`missed*` functions after the catalog picker. Its own eye button (`#pcEyeBtn`);
figures are `.trip-figure`.

- **Missed orders live only in `trip_missed_orders`** (`migration/trip_missed_orders.sql`): never in
  `products`, `trip_items`, stock counts, Trip Detail's figures or the Trips list. The test checks
  that adding, editing and deleting them writes to no other table and leaves the trip's stats as
  they were. No figure on the Trips list (kept uncluttered).
- **Columns**: `trip_label`, `product_id` (a catalog product, when picked or matched by link),
  `item_name`, `item_url`, `brand`, `client_id`, `fr_price`, `uk_price`, `expected_sale_price` and
  `expected_profit` (**each**; the totals multiply by `quantity`), `reason`, `note`. Reasons
  (`MISSED_REASONS`, also the SQL check): out_of_stock, price_too_high, client_dropped, not_found,
  detaxe_refused, no_time, budget, other ("Other" needs a note).
- **The form** (`#missedOverlay`): Link / From catalog / Type it. A link is matched to the catalog
  (its own link, the other country's link from `build()`, or brand + sku) and fills that product's
  prices; otherwise brand comes from `BRANDS`/`genericBrandName`, a name from the link's words, and
  "find them on Google" runs `serperLookup` for each side one after the other (only when tapped;
  fills empty fields only; no card, no catalog row). A retailer's link (`retailerFor`) is never
  priced. **Expected sale and profit use the card's normal pricing** (`pcNormalPricing`: FR ×
  (1 − refund) × today's rate, plus margin, floored at UK − `SAVE_CAPS`) until typed over; a typed
  sale with no typed profit gives profit = sale − cost. The note under them says how it was worked
  out.
- Until the table exists the sheet shows the SQL (Copy / Open the SQL editor) and "Add" is off.
- **Tested** headless (2026-12-17, fake Supabase): table missing; summary, headline and both
  groupings; another trip's rows left out; add by typing (cap applied, "Other" needs a note), from
  the catalog (typed sale changes profit, client saved), by a catalog product's FR link, by an
  unknown brand's link (brand and name from the link, no Serper key message); edit, delete with
  confirm; eye; trip totals unchanged.

### Store finder: removed (2026-12-18)

Trip Detail used to end with a MapLibre map of the brands' Paris stores (`#storeFinder`,
`PARIS_STORES`, the `sf*` functions, "Locate me"). Removed on user instruction ("we don't use
it"), with its CSS, the on-demand MapLibre/OpenFreeMap/Nominatim requests and the
`kickbros_hotel_geo` cache. "Create trip" still writes `trips.hotel_name` (the hotel picked on Plan
next trip, in its own update so a missing column can't stop the trip saving), but nothing reads it
now. To bring the map back, it's in git history before this commit.

### Home trip widget (`#tripWidgets`, top of the Home tab)

Full-width cards right under the Home heading and above the section tiles, because they're
time-sensitive. Dark "Paris at night" styling (midnight blue, a faint lit Eiffel Tower drawn as an
inline SVG data URI in `--tower`, so no image request), deep green while a trip is on. Built from
the `trips` table's `start_date`/`end_date` (no schema of its own). Rules, all in
`pickWidgetTrips`/`buildTripWidget`:
- Active trips (today within start–end, inclusive) come first in green as "Active Paris Trip"
  with a "DAY 2 OF 3"/"TODAY" label (`tripDayLabel`, shared with the trip page), then
  upcoming ones ("Paris in 12 days", "Paris tomorrow"), capped at 2 cards. Past trips and trips
  without a `start_date` never show; a missing or earlier-than-start `end_date` means a one-day trip.
- "Today" is the **Europe/London** calendar date (`londonToday`), compared as `YYYY-MM-DD` strings,
  never a UTC timestamp or the device's own zone, so a trip is active all day and the countdown
  changes at London midnight. Recomputed on load, on switching back to Home, and on
  `visibilitychange` to visible (so it's right after midnight).
- The place name comes from the label (`tripPlaceName`: "PARIS AUGUST 2026" → "Paris", dropping
  month/year/filler words, falling back to the whole label).
- With nothing active or upcoming, a quiet "No trips planned" card opens Plan next trip. It reads
  `trips` itself rather than via `loadTripMeta`, which turns a failed read into `{}`: on a failed
  read, or with no Supabase set up, the widget stays hidden instead of claiming no trips.
- Each card spans the column (the width of two tiles, like an iOS medium widget) at 2:1, stacked.

### Known-SKU cache (`localStorage`, separate from the Catalog)

Unrelated to the Supabase catalog — this is a small local cache keyed by brand+SKU
(`getSkuEntry`/`saveSkuEntry`) so re-checking the same Dior/LV item later pre-fills instantly.
Only ever populated for `scrapeBlocked` brands (see `syncSkuCache`, gated on `current.sku` /
`current.brandKey`, which are only set inside `showManualMode`). Deliberately not merged into
the Supabase catalog — it's a UX shortcut for the manual-entry form, not a data record.

### Migration script (`migration/import_trips.py`)

One-time, not wired into the app. Imports the old Excel-based trip tracking
(`Personal Shopping.xlsx`, one sheet per trip) into the `products` table. Reads
`SUPABASE_URL`/`SUPABASE_ANON_KEY` from the environment (never hardcode real credentials into
this file — it's committed to a public repo). Has an explicit `TRIP_SHEETS` allowlist rather
than pattern-matching sheet names — the workbook has draft/duplicate/unrelated sheets
(`Sheet1`, `GOYARD`, `Copy of PARIS JAN 2025`, `PARIS BUDGET 2025`, `Marketing`, ...) that
don't match the trip-sheet column layout or would double-import real data. Run
`--dry-run` first — it prints per-trip row/status counts and every row where brand inference
failed, without writing anything.

### Marketplace (WhatsApp group exports → listings; Home tile, `#marketplaceView`)

Listings from the WhatsApp WTB/WTS groups the business is in. A **tile on Home** (`data-go=
"marketplace"`), no sixth tab: like Settings it's in the `views` map and `switchTab` keeps Home
highlighted. Two ways in, **one set of rules**:

- **`scripts/import_whatsapp.mjs`** (Node, no npm, macOS only: photos go through `sips`) for the
  first big load from the laptop. Reads a folder of exports (the Mac export tool's per-chat
  `<name>/<name>.html` + `media/`, WhatsApp's own `_chat.txt`/`WhatsApp Chat with …txt` unzipped
  with its photos, or CSV), never copies anything into the repo, and keeps its working files in
  `~/.kickbros-marketplace-cache` (`--cache`). Env: `SUPABASE_URL`, `SUPABASE_ANON_KEY`. **Always
  `--dry-run` first**: it uploads nothing and prints chats, posts, listings after de-dup, photos
  and MB against the free plan's 1 GB storage / 500 MB database. Resumable: stop it any time.
  **`--reprocess`** after a rules change: every post of the export is read again from scratch and
  every row rewritten; rows the new rules no longer make are deleted, but only rows wholly from
  chats in this export and no newer than it (an in-app top-up isn't judged by an older export).
  Hide is kept (never sent), a hand move is copied over by row id, uploaded photos aren't re-sent
  (the cache's `uploaded-<project>.json`). Every real run also reads each invite's group name (see
  Group links). `--wa-base` points that at a test server.
- **"Import chats"** in the app for top-ups: several .zip/.txt/.csv at once, zips read with
  **JSZip 3.10.1** (cdnjs, SRI, loaded on first use). A zip's `_chat.txt` takes the zip's name.

**The rules live in index.html between `// @mp-rules-start` and `// @mp-rules-end`** (`const MP`),
and the script runs that exact text (`new Function(block + 'return MP')`). So the block must stay
self-contained: no DOM, no outer helpers, nothing but plain JS. Change a rule there and both
importers change; bump `RULES_VERSION`. Pieces:

- **Parsing**: the HTML export (`window.CHAT_MESSAGES_HTML`, date dividers `YYYY/M/D`, `message-row
  other|me`, `media-container image|video`, `revoked-msg`), iPhone `[dd/mm/yyyy, hh:mm:ss] Name:` and
  Android `dd/mm/yyyy, hh:mm - Name:` lines (UK, US or year-first order worked out from the dates
  themselves, am/pm, `<attached: …>`, `… (file attached)`, `<Media omitted>`/`image omitted`,
  "This message was deleted", system lines incl. iPhone's long encryption notice), invisible
  characters stripped. Senders: `~ Name +44 …` → name + phone; key `p<digits>` or `n:<name>`.
- **Message hash** (re-import never duplicates): `hash32('m1|' + groupKey + '|' + minute + '|' +
  text + '|' + n)`, n = how many identical (minute, text) came before in that chat. Not the sender
  (exports name the same person differently). An export from another time zone shifts every time,
  so a post counts as imported under ±1h/±2h too (`hashVariants`). Hashes are taken under the
  chat's own name, before the script's "(2)" for two chats with one name.
- **Posts**: one sender's messages each within 3 minutes are one post, except two captions are two
  posts and photos after a "photos then caption" post start the next.
- **Items**: a dealer's list is one item per line (`splitItems`): watch lists by reference, with
  header lines ("AP used fullset", "Patek box & papers") carried down and a bare "329k" in the
  list's currency, else the chat's (`chatMoney`); reseller lists where every line has a brand and a
  price. Kinds: listing, request (WTB/pwtb/ISO/"anyone got"…, and since rules v4 a post that
  starts "want to buy"/"looking to buy"), chat, link; spam (IPTV, clone cards,
  forex…) is chat. **Any post with a chat.whatsapp.com invite is a link post**, never a listing,
  even with a price (user instruction: invites go to Groups, once each).
- **Extraction**: brand incl. slang (LV, CC, B23/B30, AF1, St Louis, AP, RM…), price (£1,450,
  1450£, €, $, HKD/HK$, USDT, 1.4k, 1.25m, "shipped"; RRP/retail marked so the asking price wins;
  "-26%" and "18k gold"/"4K" never a price; "DM for price" = no price; a bare "1.4k" is £ in a
  fashion post), size, condition (Worn once / Like new / New / Used), item name (first real line,
  price and condition words removed). Watches: reference (`findRefs`, `refBase`, the maker from its
  pattern in `brandFromRef`), model, year, set (`full_set` / `box_papers` / `watch_only`). A post
  is a watch on a watch brand, the word watch, HKD/USDT, or one reference that can only be a
  watch (`strongRef`: 126610LN, 15510ST, 5711/1A).
- **Money, Hong Kong dealers** (rules v3, from the real export): most watch listings are HK
  dealers'. **A bare "$" is HK dollars** in a post with a Hong Kong place ("Ready in HK", 🇭🇰,
  "Hong Kong") or HKD written elsewhere and no USD, or in a chat that's mostly Hong Kong
  (`chatMoney`: 3+ posts and twice as many HK posts as US); otherwise USD. The same line saying
  `hkd`/`usdt`/`usd` after the number wins ("$1,700,000hkd", "$595k N10/26 HKD", "$450,000 Usdt").
  `dollarOf` decides per post; `findPrices(text, default, dollar)` takes it. Live, "$92,000" for a
  278241 and "$1.36m" for a 126525 are HK$, not US$. HK typos are read: `hk399k`, `hkdd320k`,
  `HKaD469K`, `HKK829K`, `KD395K` (a lone `kd` only right before the number), `newhkd300k`.
  "k" can be doubled or run into the card date (`581kk`, `💲385kN2`, `117kw11`); 💲/＄ are `$`;
  `usdt~545k` allows `~`/`≈`. A suffix number must start a word ("n7/2026 170k usdt" is 170k, not
  26,170k; "N10 usdt" is a card date) and a letter-currency right after a k/m number belongs to it
  ("4.6m usd 2024" is US$4.6m). In watches an HKD amount under 10,000 or a USDT one under
  1,000 has lost its k or m ("hkd348" → 348,000, "hkd1.38k" on a 5980/1R → 1.38m) and anything
  under 100 isn't a price. **A currency and its number never span a line break** ("278000hkd⏎5226g"
  read as HK$5,226 on the first live run), and a date or year is never the price: "hkd 2025-10",
  "HKD 8/25", "hkd 05/2026" (a number ≤ 31 or a year followed by `/`/`-` digits), "135000 HKD 2025"
  (a year after a letter-currency that follows another number, unless attached: "19k hkd2.118m"
  is 2.118m), "2025 HKD2.2M", and a bare year before HKD/USDT. Seller typos like "HKD1 45M" (1.45m)
  or "HKD10k" (100k) are left as written. In the export this moved US$ watch
  listings from 2,799 to 54 (they were HK$) and priced the "hk399k"-style ones.
- **Duplicates** (`addItem`): same seller + same or ≥85% similar text (prices taken out), or same
  seller + photo within 8 bits (dHash, 9x8 from a 144x128 copy; not if the prices differ by over
  30%); a different seller + photo within 5 bits, or the same long text (≥8 words). Merged rows keep
  every occurrence (`occurrences`: post key, seller, group, time, price), and sellers/groups/
  repost_count/first_seen/last_seen/price are recomputed from them (`refreshDerived`, sellers
  cheapest first). A row's id is `uuidFrom(first post key)`, so merging the same post twice does
  nothing.
- **Photos**: a listing's photos are from its **first post that has any**, at most 4 (a repost or
  another seller's copy adds none). Stored as `p/<id>.jpg` (800px, JPEG 75%) plus `t/<id>.jpg` for
  the first (360px, 70%) in bucket `marketplace-images`; id = the first 32 hex of the original
  file's SHA-256, the same in the script and the app. Requests and chat get no photos.
- **Group links**: every chat.whatsapp.com code, one row per code (`addLink`), with who posted it
  where and when. **`group_name` is WhatsApp's own name for the group**, read from the invite page
  (`https://chat.whatsapp.com/<code>`, `<meta property="og:title">`, `MP.waInviteName`; that page
  has no CORS, so the script reads it, and the app goes through the relay's `wa-invite`, below):
  `null` = not read yet, `''` = the invite no longer works (WhatsApp's title is empty), else the
  name. The message's own first line (often "Click to join now") is only kept as `lb` on each
  occurrence and shown until the name is read (`MP.linkLabel`). No schema change.

**What's written**: rows go through `MP.dbRow` / `MP.dbLinkRow`, which **never send `hidden`**,
and `section` is always the stored row's, so Hide and a hand move (`section_set_by_user`) survive
every re-import. Message hashes are written **last**, so an import that stops part-way is simply
redone next time.

**The screen** loads listings only (`is_listing = true`) with a slim column list, in parallel
pages of 1,000; the rest (WTB posts, chat) loads straight after, for WTB (below). Chat text only
ever goes in through `textContent`. **WTS / WTB / Discounts / Groups** switch with counts (user instruction
2026-12-12: "create a wtb and wts section"); WTS has Fashion / Watches under it (`#mpWtsSeg`,
`mpWtsSub` remembers which), WTB has To quote / Sellers in groups (`#mpWtbSeg`, `mpWtbSub`; it
opens on To quote, and the WTB count is To quote's items still to do), and `mpSection` is `fashion |
watch | quote | wtb | discounts | links`. In WTS the
"Show chat posts" filter adds only chat (WTB posts are in WTB, invites in Groups). Cards show no seller names (user instruction): just
"N sellers" when there's more than one; the names are inside the listing. **A listing with no
brand is left out** (user instruction: "if there's no name, hide it"; a watch counts as named when
another listing of its reference has the brand, `mpNamed`), counts included, unless the filter
"Show listings with no brand (N)" is ticked; requests/chat aren't affected. Fashion is a grid
(48 cards at a time, more on scroll via an IntersectionObserver), Watches is **one card per
reference** (`refBase`) with every seller inside, cheapest first. Prices in other currencies show
"≈ £" from Frankfurter (`kickbros_mp_rates`, 12h; AED by the USD peg), which is also what the
price filter and sort compare. Filters per section (brand, model, set, year, size, seller, group,
£ range, date, requests, hidden-only). The detail sheet: photos (swipe), sellers cheapest first
with a wa.me "Message" each, groups, the original post, **Check price** (fashion listings),
**Message seller** (cheapest seller with a number), Move to Watches/Fashion, Hide/Unhide.
**Groups** pane (`mpVisibleLinks`): one row per group, titled with its WhatsApp name and an "Open
in WhatsApp" button (the invite link); invites that no longer work are left out, and the same name
under several invites (a reset link) shows once, the newest. Unnamed links are looked up through
the relay (`mpLookupLinkNames`, 25 a call, once per session, the answer saved with a narrow
`{ group_name }` update); an older relay answers 400 and the message's label stays. **Top
spammers** = duplicate posts + links per sender.

**Download with logo** (listing detail, under the photos; `mpLogoDownloadRow`, `mpStampPhoto`):
every photo of the listing with the KICK BROS logo-with-text, **top centre** or **bottom left**
(choice kept in `kickbros_mp_logo_pos`). **The logo is vector** (`MP_LOGO_PATH`, outlines traced
from the user's 2000px white logo file with potrace, 99.4% pixel match, in a 745x792 box), filled as
a `Path2D` at the size it's drawn, so it's sharp at any scale (user report: the first version, a
360px PNG with 16 alpha levels on an 800px photo, was blurry). The output is at least 1600px on its
long side (`MP_LOGO_OUT`; the stored photos are 800px, scaled up with `imageSmoothingQuality:
'high'`), JPEG 95%, so the logo stays crisp when the picture is zoomed. No image file is loaded for
the logo, so nothing can taint the canvas; Supabase Storage sends `Access-Control-Allow-Origin: *`,
so the photo is loaded with `crossOrigin`. White unless more than 12% of the logo's pixels would
sit on a patch with under 2:1 contrast (`mpPickLogoColour`); then the brand's other colours, black
`#0a0a0a`, blue `#00b0ff` or grey `#7d7d7d`, whichever clashes least (the user's KB files in those
colours have no text, so the logo-with-text is filled in that colour instead: user instruction
"the logowtext should be the main one"). To redo the outlines from a new logo file, trace its alpha
(inverted: potrace fills the dark side) and keep the path's 745x792 box or update `MP_LOGO_W/H`.
The note under the button says when a colour other than white was used. Phones get the share
sheet (all photos at once), desktops a download per photo. The logo is a third of the photo across
(0.33 of the short side top centre, 0.3 bottom left; user: "upscale my logo", it was a fifth).

**With the price** ("Add the price" tick in the same row, remembered in `kickbros_mp_logo_price`):
every photo also gets an Instagram-caption-style **"£x"** (`mpDrawPriceCaption`: Inter 800 on a
rounded box, bottom centre, or bottom right when the logo is bottom left; black box on a light
patch, white on a dark one). **x = `mpSellPrice`**, the user's markup on the listing's price as the
listing shows it (`sellers.find(price)`), in £ via the Marketplace rates: **over £3,000 +5%,
£1,000 to £3,000 +10%, under £1,000 +£60**, rounded to the pound. The rule jumps at the edges
(£3,000 → £3,300 but £3,001 → £3,151; £999 → £1,059, £1,000 → £1,100): that's the rule as given,
don't smooth it. The tick shows the result and how it was made ("Seller's £1,350 + 10%") before
anything is downloaded; with no price, or no rate for its currency yet, it's disabled and says
why. The file name gets `-price`.

**WTB: Sellers in groups** (user instruction: "for the messages that say wtb, put on it the prices of people who are
wts (if anyone is selling it) so i can try middle man it"). Code: the `mpw*`/`mpWtb*` functions
above the Google photos block; display only, nothing is saved.
- **Wants** (`mpwWants`): each line of a WTB post that names something is one want: a watch
  reference (plus its dial colour, if the line names one), or the words left once filler
  (`MPW_STOP`: WTB words, "pm me", "taking cheapest", "pay ready", "ldn meet", condition, box…),
  sizes and the brand's own words are taken out. A size on a line of its own goes with the want
  above it; lines after a "WTS" line are what the buyer is selling. A post with prices on 3+ lines,
  or 3+ references each with an amount, is a dealer's stock list that says "wanted" somewhere, and
  has no wants. A want needs a reference; or a brand and a model word (`MPW_GENERIC`: kinds of
  thing, colours, materials, bag sizes aren't model words); or a brand, a kind of thing and a size
  ("Alo tracksuit M"); or, with no brand, two words, one a model word ("Navy Miler").
- **Words** (`mpwToks`) are read the same way on both sides: J4/AJ4 = Jordan 4, AF1 = Air Force 1,
  Omni9 = Omni 9, Saint = St, gray = grey, plurals dropped.
- **Sizes** (`mpwSizes`): every size a line names: UK/EU/US numbers ("UK12/EU46" is both, "6-12"
  every half size, a bare "size 43" is EU), letters (S…XXL, small/medium/large). `mpwSizeFit`: a
  shared size = their size; sizes of the same kind with none shared = left out; the listing naming
  none, or only another kind (UK against EU, no conversion) = "check size".
- **Matching** (`mpwMatch`, an index of the listings by word built in steps after loading,
  `mpWtbEnsure`): every word of the want on one line of the listing, or two lines in a row (so a size
  or price elsewhere in a long post can't complete it); the brand agrees (any brand on those lines,
  else the listing's; Jordan counts as Nike); the size doesn't clash; a watch by `refBase`, and a
  listing naming another dial colour is left out ("gold"/"yellow" don't count: that's the case). The
  buyer's own listings never match. Hidden listings are skipped (`mpWtbRematch` after Hide).
- **Price** of a match: in a post that prices several things, the matched line's own price (none on
  that line = no price), never the post's first; otherwise the cheapest of that listing's sellers
  (not the buyer).
- **The screen**: Sellers in groups opens on the posts someone's selling for ("Show": that / every WTB that names
  an item / every WTB post), newest first, or Most sellers / Cheapest seller / Asked most often.
  A card shows each want with "N selling · from £X", counted and priced in the buyer's size when
  any are (the rest "+N to check size"), the budget and "£X under it" when the post gave one. The
  sheet (`mpOpenWtb`): buyer(s) with Message (wa.me "Hi, are you still looking for the X?"), then per
  want the sellers, their size first then cheapest, each with the matched line, size/dial note,
  price (≈ £) and Message (the seller's usual "still available?"); a row opens the listing, with
  "‹ Back to the WTB post". Hide/Unhide work as for listings.
- **The other way round**: a listing someone wants has a "Wanted" badge on its card and "Someone
  wants this" / "N people want this" in its sheet (`mpWantedBox`, a watch reference's sheet too),
  each buyer with Message. Badges are added to cards already on screen when matching finishes
  (`mpWtbBadgeCards`), so the grid isn't redrawn.
- **Live, 2026-12-12**: 1,189 WTB posts, 697 name an item, 107 have someone selling it (88 with a
  price); matching took under a second on a laptop. Tested headless on synthetic data (budget gap,
  size clash, dial colour, the buyer's own listing, a two-item post, a stock list, hide/unhide,
  search, sorts) and against the live data, read-only.

**WTB: To quote** (`#mpQuotePane`, `mpSection === 'quote'`, the WTB button's default). **You as the
middleman** (user instruction 2026-12-18: "the WTB isn't meant to be pulling info from a website,
it's meant to look at who's WTS and I can then middle man it and charge on top"). It replaced a
first version (2026-12-17) that priced each want on the brand's own site through Serper; that code
(`mpqCheck`, the search queue, "price them all", check reasons, Savings card) is gone, and **To quote
makes no Serper calls**. Code: the `mpq*` functions just above `mpqMakeRequest`, using the WTB
matches above (`mpWtb.entries`, `w.matches`).
- **What's on it**: one card per want (`mpqBuild`) that at least one WTS listing matches, any brand,
  watches by reference included. Wants nobody is selling, and posts naming no item, are under the
  collapsed "Nobody selling yet (N)", each with Message. Hidden WTB posts are left out. Newest
  first, biggest profit, or most sellers; filter by status (default "To do": new and quoted) and
  brand; search.
- **The figures** (`mpqPick`, `mpqFigures`): the seller is the one picked in the sheet, else the
  cheapest with a £ price in the buyer's size (or cheapest at all when none says their size). Seller's
  price = a price typed for that seller, else the listing's in £ (Marketplace rates). **Quote = the
  seller's price plus your usual markup, `mpSellPrice`** (the same rule as "Add the price" on
  photos: over £3,000 +5%, £1,000 to £3,000 +10%, under £1,000 +£60, whole pounds), unless a quote was
  typed. Profit = quote − seller's price. The card: "Seller £1,300 → quote £1,430 · profit £130", the
  budget fit, "N selling · from £X", and "Check the size/dial with the seller" when the picked
  listing doesn't say.
- **Names** (`mpqTitle`): the buyer's line with WTB words, "pm me", the budget, "size UK 9"-style
  sizes and punctuation taken off and the brand off its front ("Looking for Goyard Saint Louis PM,
  anyone?" → "Saint Louis PM"); bag sizes (small, medium, PM…) are kept (`sizeInName`: then no
  "Size M"). Messages use `mpqItemName` (brand added back unless the title starts with it: "Goyard
  Saint Louis PM", "Rolex 126610LN").
- **The sheet** (`mpqOpen`): "Buying from <seller>" with their line; editable **Seller's price** (what
  they told you; saved as `seller_price`) and **Your quote** (typed = `price_source` `quote`; "Use my
  usual markup" goes back), profit, how it was worked out and the budget ("£20 over their £1,300
  budget. Quoting their budget would still make £100."); the **reply** (default "Hi, I can get you the
  {item} for {price}. Want it?", "Make this wording my default" saves it per device in `localStorage`
  `kickbros_wtb_mm_reply`, a new key since the old one's wording was for buying new in store),
  **Copy reply**, **Message buyer** (wa.me with the reply), **Message seller** (the picked seller,
  "is the X still available?"); status (New / Quoted / Won / Lost / Ignore; setting one saves the
  quote, profit and seller as they are then), and on Won **"Add as a client request"**
  (`mpqMakeRequest`: the client matched by the last 10 digits of their WhatsApp number, else added
  with source "Marketplace WTB"; the request says "<item> (size), quoted £X, from <seller> at £Y");
  then **Who's selling it**, every match with **Use** to buy from that one instead, its listing,
  price and Message; then who asked and the original post.
- **Saved in `marketplace_wtb`** (`migration/marketplace_wtb.sql`), one row per want, `key` =
  `<post id>|<want label, folded>`, upserted on `key` with only the columns that changed. The seller
  columns (`seller_listing_id`, `seller_key`, `seller_name`, `seller_price`) were added 2026-12-18 at
  the end of that file (re-runnable). Until they exist (`mpqSellerCols`, probed on load, or a
  PGRST204 on save) everything else still saves and a note asks to run the file again. Rows from the
  brand-site version (`price_source` catalog/google/typed/none) keep their status; their quote and
  reply are ignored on screen. In the nightly backup and Settings' backups, and removed by "Delete
  all marketplace data".
- **Budgets no longer block matches** (`mpwNoMoney`, `MPW_MONEY_RE`, in `mpwWants`): a budget on the
  buyer's item line ("WTB Lady Dior medium black, budget £5,500") used to become part of the want, so
  "5" and "500" had to be on the seller's line and nothing matched. Money is taken out first: a
  number with a currency sign/word, or after budget/max/under/up to/around/paying; model numbers
  ("Jordan 4", "Jackie 1961", "Speedy 25 £1,200") stay. This also changes Sellers in groups.
- **Tested** (2026-12-18) headless with a synthetic chat only (made-up names, Ofcom drama numbers),
  fake Supabase: five wants with sellers (+5%, +10%, +£60, a watch, a budget over and under), the
  cheapest seller picked, Use another seller, typed seller price and quote, Copy / Message buyer /
  Message seller, Quoted saving the figures, Won → new client and request, sorts, no Serper calls,
  reload keeping the pick, an old brand-site row ignored, a table without the seller columns, the
  table missing; the regex on 13 lines; the SQL on PGlite (old table gets the columns, row kept).

**Discounts** (`#mpDiscPane`, the "Discounts" button between WTB and Groups; `mpSection ===
'discounts'`). Posts offering a discount: staff / VIP / friends-and-family discounts, private sales,
codes, vouchers and gift cards, cashback, tax-free shopping, "20% off at Printemps".
- **Read from the text when the Marketplace loads, never stored**: `MP.discountOf(raw_text,
  { kind, posted })` in the rules block (run on listing and chat rows in `mpPrepRow`, as
  `r._disc`). So a rule change shows at once, with no SQL, no `--reprocess` and no
  `RULES_VERSION` bump. The importer's dry run prints "Discount posts N".
- **What counts**: a staff/VIP/F&F/private-sale phrase, a code ("discount code", "use code",
  "code KB25OFF", never a bag's "date code"), or cashback, on its own. "x% off", a voucher or
  tax-free only when it's about a shop (a store in `DISC_STORES` named, "everything / all brands",
  in store / online) or offered as a service. Never: a request (that's WTB), an invite post, spam,
  a listing priced against retail ("30% below RRP"), an item with an asking price and no store
  ("£450, 20% off for a quick sale"), or "bought with my staff discount" on a priced item.
- **What it reads**: type, % (fees and the tax refund taken out first: "10% off + 12% détaxe" is
  10% off, tax free too; several % or "up to" = "Up to"; "£500 gift card for £420" = 16%), stores
  (`DISC_STORES`: UK, Paris, online and other department stores, each with its city and which
  price a discount there comes off), brands (named, less excluded ones: "except / excl. / not
  valid on / no Chanel / Hermès excluded"; "all brands / everything / storewide"), in store /
  online / both, location (places named, else the store's city), min spend, full-price-only or
  sale-only, fee (% or amount), code, and **end date** (`discValidUntil`: "until 24 Dec", "ends
  31/12" (day first), "20-24 Dec", "today only", "this weekend", "end of month", "until Sunday",
  relative to the post's date; a date with no year takes the post's year). No end date = shown as
  live, "No end date given".
- **One card per offer**: rows are already one per seller and text (the rules' de-dup); the screen
  also joins rows with the same text, or the same type, % and store with ≥80% of the same words,
  so a message forwarded by several people shows once ("2 people · 2 groups"). Card: headline
  ("20% off", "Up to 40% off", "12% back", "Staff discount"), store (or "Gucci boutiques"),
  kind/brands/where/location, conditions, then end date, who and where posted, age. Expired (end
  date before today, London) at the bottom, greyed. Sort: newest, biggest %, most groups.
  Filters: store, brand (named brands plus the app's own `BRANDS`; picking one shows the offers
  naming it and the all-brand ones not excluding it), in store / online, at least %, location,
  hidden only. Tab count = live, not hidden.
- **Discount rows are left out of WTS** (`mpSectionRows`, the WTS counts).
- **The sheet** (`mpOpenDiscount`): headline, chips, conditions, code, dates, who's offering
  (each with Message: wa.me "Hi, is the 20% staff discount at Harrods still available?"), then
  **"What would it cost?"** (`mpDiscCalc`): a link (`pcLinkInfo` + `catalogMatchForLink`, or
  "find them on Google" via `lookupLinkPrices`, the same helpers as Perfect conditions) or a
  catalog pick fills FR/UK; discount % and fee % are editable. Off the FR price (a Paris store):
  FR × (1 − %) then détaxe at today's rate (+ fee); off the UK price: UK × (1 − %) (+ fee), no
  refund. When the store doesn't say which (an online store, a brand with no place), it asks.
  Then the normal FR détaxe cost, cheaper/dearer by, and profit at the normal sale price (the
  card's pricing, `pcNormalPricing`) against the normal profit; under the min spend is flagged.
  Then groups, the newest original post, Hide/Unhide (every row of the offer).
- **Tested** (2026-12-17) with synthetic chats only: 21 rule cases in Node (incl. listings,
  requests, invite posts, date codes and watch lists that must not count) and the app end to end
  (two made-up `_chat.txt` groups imported through "Import chats" against a fake Supabase: 5 cards
  from 6 rows, the repeated Harrods offer once, expired last, WTS without them, every filter,
  Message links, both calculators against hand-worked figures, the min-spend warning, the
  which-price question, Hide saving every row).

**Check price**: the brand must be one `knownBrandsForRetail()` knows; the item name is cleaned
(`mpNameForSearch`) and must name a model (`nameHasModelWord`); then `findBrandPageByName` (the
`site:` search that `runRetailerCheck` uses, factored out) finds the brand's page and
`startCheckFromUrl(link, { foundFrom: 'Marketplace', marketplace: { price, currency, gbp, seller } })`
runs the normal check. The card says "Found from a Marketplace listing (seller)" and shows
**Seller's price** and **Margin vs seller's price** (`#mpSellerRow`/`#mpMarginRow`: your sale price
minus their price in £, in `recalc()`). `current.marketplace` is cleared by any other check.

**Google photos for cards with none** (user instruction: "for everything that doesn't have an
image, use what we do and get them images via the names"). Most watch listings are text only, so
most cards had no picture. A card with no photo gets Google Images' picture for it, the same
`/images` search Prices uses (`serperImageSearch`; Google's own gstatic thumbnail, CORS `*`, cached
a year): **one search per watch reference** (`"Rolex 126610LN"`, brand from `mpRefBrands`, now a
map ref → most-named brand; every listing of it shares the picture) and **one per fashion item
name** (brand + `mpNameForSearch`, brand words dropped however they're spelt, "&", size lists and
trailing sizes dropped, 8 words at most, no picture for a name with no real word left). A watch
picture counts only if its title/link/URL has the reference in it (the first result often doesn't);
a fashion one needs a word of the name. Code: the `mpImg*` functions above the detail sheet.
- Saved in **`marketplace_images`** (`key` = `ref:<ref>` / `name:<folded query>`, `url` the
  thumbnail, `''` = searched and nothing usable, `full_url` the original, `source`), so nothing is
  searched twice on any device, and a re-import or `--reprocess` never touches it.
- **The thumbnail is copied into the `marketplace-images` bucket** (`g/<hash32 of the key>.jpg`,
  `mpImgCopy`) as soon as it's found, and `url` is the copy's public address, so a picture Google
  takes down doesn't disappear (user's choice, 2026-12-12). gstatic sends CORS `*` and JPEG (checked
  with curl); anything else is redrawn as JPEG, since the bucket only takes JPEG. About 20KB each,
  so ~55MB for every card. Rows still pointing at Google (saved before this, or whose copy failed)
  are copied in the background a few seconds after loading (`mpImgCopyOld`, one at a time). If the
  copy fails, Google's link is kept; an upload refused (bucket or policy) stops copying for the
  session and the photo line says so. No new SQL: it's the bucket the importer already uses.
- **When**: cards are searched as they come near the screen (an IntersectionObserver; a card that
  scrolls away before its turn is dropped from the queue, an opened listing goes first), one at a
  time and only while no other Serper request is waiting (see the Serper section). The line under
  the stats (`#mpImgRow`) says how many cards still have none; **"Find them all on Google"** asks
  first (count, 1 Serper credit each, rough time), then runs them all in the background with
  progress and Stop; it carries on from where it was after a reload since everything's saved.
  Live 2026-12-12: 2,648 named watch references + 69 fashion items without a photo (dry run with
  Serper stubbed; references whose listings have a seller's photo, unnamed ones and hidden ones
  aren't counted).
- A failed search (Serper refusing, e.g. no credits, or unreachable) stops everything with the
  reason and "Try again"; nothing is saved for it.
- **Shown as Google's, never as the seller's**: contained on white with a "Google image" tag on the
  card; in a listing or a reference's sheet, the original picture when its site lets it load
  (`no-referrer`), else the thumbnail, with "Photo from Google (site), not the seller's". No
  "Download with logo" for it. The searches are in "Copy what Google returned" (`mpImgLog`, last 40).
- `mpFetchAll` reads its first page with `count: 'exact'` instead of a HEAD count: a table that
  doesn't exist answers HEAD with an empty 404, which supabase-js reads as "no rows", so a missing
  table looked empty (the photo search ran once per page load before its save failed). With
  `marketplace_images` missing, the line says to run its SQL and offers to copy it.

**Settings → "Delete all marketplace data"** (confirm first) removes every photo under `p/`,
`t/` and `g/` (the Google photo copies) (an empty answer from `remove()` means the delete policy is missing, and it says so), then
all rows of the Marketplace tables, `marketplace_images` included.

**Tested** (2026-12-12) with synthetic exports only (made-up names, Ofcom drama numbers,
generated photos): an iPhone zip, an Android zip in US date order, Android .txt files, a CSV; the
script against a fake PostgREST/Storage server (dry run, real run, the same again adding nothing,
hide/move surviving a re-import) and the app in headless Chromium (import, every count, filters,
watch grouping, detail, wa.me links, Hide/Move after a reload, re-import, Check price to the card's
margin, Delete all), then the script followed by the app on the same exports (0 new) and a top-up
whose photo, hashed in the browser, joined the script's listing. Rules v3 added (synthetic too): HK
"$" by place and by chat, typo prefixes, a no-brand listing hidden and shown by the filter, an
invite post with a price going to Groups, names read from fake invite pages (the dead one left
out), `--reprocess` (hand changes kept, a stale row removed, another chat's row kept), and the logo
download (position from the saved image's pixels; black on a white photo, white on a dark one).
The real export was loaded on 2026-12-12 and reprocessed with v3 the same day; the relay's
`wa-invite` was tested under Node against a live and a made-up invite.

SQL, once (Supabase SQL editor; the anon key can't run DDL):
```sql
create table if not exists marketplace_posts (
  id uuid primary key,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  kind text not null default 'listing' check (kind in ('listing', 'request', 'chat', 'link')),
  is_listing boolean not null default true,
  section text not null default 'fashion' check (section in ('fashion', 'watch')),
  section_set_by_user boolean not null default false,
  hidden boolean not null default false,
  brand text,
  item text,
  price numeric,
  currency text,
  size text,
  condition text,
  raw_text text,
  photos text[] default '{}',
  photo_hashes text[] default '{}',
  text_key text,
  sellers jsonb default '[]'::jsonb,
  groups jsonb default '[]'::jsonb,
  occurrences jsonb default '[]'::jsonb,
  repost_count int default 1,
  first_seen timestamptz,
  last_seen timestamptz,
  watch_ref text,
  watch_model text,
  watch_year text,
  watch_set text check (watch_set in ('full_set', 'box_papers', 'watch_only'))
);
create index if not exists marketplace_posts_is_listing on marketplace_posts (is_listing);
alter table marketplace_posts enable row level security;
create policy "allow all" on marketplace_posts for all using (true) with check (true);

create table if not exists marketplace_messages (
  hash text primary key,
  post_id uuid,
  group_name text,
  created_at timestamptz default now()
);
create index if not exists marketplace_messages_created_at on marketplace_messages (created_at desc);
alter table marketplace_messages enable row level security;
create policy "allow all" on marketplace_messages for all using (true) with check (true);

create table if not exists marketplace_group_links (
  code text primary key,
  url text not null,
  group_name text,
  occurrences jsonb default '[]'::jsonb,
  post_count int default 1,
  chat_count int default 1,
  first_seen timestamptz,
  last_seen timestamptz,
  updated_at timestamptz default now()
);
alter table marketplace_group_links enable row level security;
create policy "allow all" on marketplace_group_links for all using (true) with check (true);

create table if not exists marketplace_images (
  key text primary key,
  query text,
  url text,
  full_url text,
  source text,
  created_at timestamptz default now()
);
alter table marketplace_images enable row level security;
create policy "allow all" on marketplace_images for all using (true) with check (true);

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('marketplace-images', 'marketplace-images', true, 2097152, array['image/jpeg'])
on conflict (id) do nothing;
create policy "marketplace-images anon upload" on storage.objects
  for insert to anon with check (bucket_id = 'marketplace-images');
create policy "marketplace-images anon update" on storage.objects
  for update to anon using (bucket_id = 'marketplace-images') with check (bucket_id = 'marketplace-images');
create policy "marketplace-images anon read" on storage.objects
  for select to anon using (bucket_id = 'marketplace-images');
create policy "marketplace-images anon delete" on storage.objects
  for delete to anon using (bucket_id = 'marketplace-images');
```
The update policy is for re-uploads (`x-upsert`); read is needed for listing and deleting. Until
the tables exist the screen says to run this SQL; the script stops with the same message.

**Privacy**: chat exports hold other people's names, numbers and photos and this repo is public.
They live only in Supabase and on the laptop. `.gitignore` covers `WAExport_*/`, `*.zip`,
`_chat.txt` and the cache folders; check `git status` before every commit. Tests use synthetic
files only.

### Content (footballer fit carousels; Home tile, `#contentView`)

Built 2026-12-22 from the user's spec (`kickbros-content-scout-and-slides.md`) and rulebook, now
**`docs/content-rulebook.md`** (the rules: sources, how many pitches, style, credit, the sheet;
where the old documents disagree, the rulebook wins). The scout (started by the Hub's "Run it" with
how many players, see "Run it" below) finds designer pieces on footballers and saves **pitches**
(one player's fit, its items and photos) to Supabase; every day the Hub offers 5, the user picks one, the Hub prices it with its own check, and the review screen
makes the carousel (dark and light) as JPGs. A **tile on Home** right after Marketplace
(`data-go="content"`), no tab of its own: like Settings/Marketplace it's in the `views` map and
`switchTab` keeps Home highlighted. The review screen is a second view, `#contentReviewView`
(`contentReview` in `views`), so leaving it through any tab runs `ctLeave()` (saves what's waiting).
Code: the `ct*` functions, just before "A #setup= link was opened". `ctCur` (the pitch on the review
screen) is a `var`, not `let`: `switchTab` reads it during start-up, before the module's `let`s exist.

**Tables and buckets** (`migration/content.sql`, run once, re-runnable): `content_players`,
`content_sources` (read from the sheet), `content_sightings`, `content_celebrities`,
`content_items`, `content_post_ideas` (the sheet's tabs), `content_pitches`, `content_days` (one row
per London date: `option_ids`, `picked_id`, `skipped`), `content_runs` (the scout's runs: status,
pitches added, players, Apify $, Google searches, summary), `content_seen_posts` (Instagram posts
already read), `content_our_photos`, `content_sheet_snapshots`; private buckets `content-photos`
(the scout's photos) and `our-photos`. Until they exist the screen shows the SQL
(`buildSqlSetupNote`). All in the nightly backup and Settings' backups.

**Daily options** (`ctEnsureDay`, `ctChoose`, `ctRank`, `ctInPool`): the pool is `available`
pitches, created within 4 weeks (`CT_STALE_DAYS`; the scout archives older ones) or pinned to today
or earlier. Ranked pinned first, then priority (1 High … 3 Low), then newest `spotted_on`, then
newest; **five** (`CT_DAILY_OPTIONS`; user, 2026-12-28, was three) **different players** where the
pool allows, else repeats. Today's row is upserted with `ignoreDuplicates`, so two devices opening
Content the same morning get the same five. If an option is picked elsewhere or archived (or the
morning had no pitches, or the day was made with three), the empty places are refilled; once a pick
is made or the day skipped, the row is left alone. **Pick** sets the pitch to `picked` and its post
idea to "In production"; the others simply stay in the pool (only one pitch a day is used, so the
pool's 21 still last). Also: put it
back (`ctUnpick`), skip the day (and undo), pin a pitch to a date (`#ctPinOverlay`; pinned to a
later day it leaves the options until then), and the **pool** (`#ctPoolOverlay`: available /
archived / posted, search; picking an archived pitch brings it back). "Pinned" and "Posted" lists
under the options; the last scout run's card (`ctRenderRunCard`) shows its figures and summary.

**Preview before picking** (user, 2026-12-27: "make sure when it gives me options on content it lets
me preview before i pick"; `ctOpenPreview`/`ctRenderPv`, `#ctPreviewOverlay`). "Preview" on each of
today's options, a pinned pitch and the pool's available and archived pitches (tapping the card's
photo does the same) opens a sheet with the slides as they'd be drawn now, side by side to swipe
through (`ctPrepare` + `ctDrawSlide` at 540px wide, in the size chosen on the review screen, with a
Dark/Light switch shared with it), the items on the slides, the ones that aren't ("needs photo",
left off), and Pin to a date / Pick this one (Pick only while today has no pick, like "Use today").
**Nothing is priced, searched or saved by a preview**: picking is what prices a pitch, so one never
picked shows "TO CONFIRM" and "£ –" in its price boxes, and the sheet says so. Tested headless
(2026-12-27, fake Supabase, synthetic pitches; 32 checks: the buttons, slides drawn and named, a Needs
photo item listed, no database writes, Light, close, the photo, Pin and Pick from the sheet, no Pick
once today's picked, above the pool, archived, 9:16 and the computer layout) and read-only against
the live pool.

**Item kinds** (`ctKind`, from the scout's `status`): built, "In store only", "Archive"
(discontinued), "Can't link", "Needs photo" and "Skip". Needs photo and Skip are never on slides
(spec: "never guess": an item that can't be identified exactly is left off); any item can also be
left off by hand (`it.off`). Slides = cover + item slides + closing, at most 20 (`CT_MAX_SLIDES`).

**Same brand, one slide** (user instruction 2026-12-24: "if many items fall under 1 brand keep them
in 1 slide if possible… can have 3 items in 1 slide if under 1 brand"). `ctSlides(p)` gives
`{ kind: 'item', it, num }` or `{ kind: 'group', items, nums, key, title }`; everything that numbers
items (caption, blockers, the same-crop warning, file names) goes through `ctSlides`/`ctSlideItems`,
never `p.items` order. `ctItemChunks`: a brand's on-slide items are gathered where its first item
is; split by photo (`ctPhotoIdx`), each photo's items into chunks of at most 3, balanced (4 → 2+2,
5 → 3+2); neighbouring chunks of the brand merge while they total 3 or fewer (so a 1-item photo and
a 2-item photo share). No brand = alone. `it.solo` ("Own slide") puts an item on its own slide,
still beside its brand's slides; "Group with <brand>" clears it. The review screen's "Same brand on
one slide (up to 3 items)" (`#crGroup`) sets `post.group` (off = one slide per item, the old
behaviour). ↑/↓ on a slide (`ctMoveSlide`) swaps with a neighbouring slide of the same brand, or
past the whole block of the next brand, and rewrites `p.items` in slide order. A shared slide's own
settings are `post.groups[key]` (`key` = brand + its chunk number in that brand: title, fact,
the shared photo's focus).
- **Drawn** by `ctDrawGroup`, after the blueprint's p04 (Dior Oblique set): the photo across the
  top, the items' shared photo with a numbered cream dot on each item's `zoom` spot, or each item's
  own photo side by side with its number; the title in gold caps (default "The <Brand>
  collection") with NEW SEASON if any item is; a column per item: zoom circle, Anton number, name
  without the brand (serif, up to 3 lines), the item's price rows, OUR PRICE box; one fact (the
  group's, else the first item's; 760 wide so it stops short of "Prices subject to change"); a
  credit for every photo on the slide, each account once. No "We can also get" strip and no
  italic line (they come with an item's own slide). The photo shrinks as price rows grow (an In
  store only item has two).
- **Review**: the slide's ↑/↓, a "Tap moves" chooser on a shared photo (which item's dot a tap
  moves; the first tap fixes the photo's crop where it was, so moving a dot doesn't move the
  photo), "Edit the slide" (title, fact, the shared photo's crop), then each item's prices and
  folded editor (`ctItemEditor`, shared with a single slide) with ↑/↓ within the slide, Own slide
  and Leave off. Zip file names use the title (`03-the-goyard-collection.jpg`).
- Tested (2026-12-24): rules in Node (15 checks: the example issue → Boston | Cisalpin, Belvédère,
  Jouvence | three Dior | Chanel | Prada; 4/5/7 items; solo; moves), and headless with a synthetic
  pitch and fake Supabase (24 checks: slides, caption numbers, zip names, title saved, tap,
  side-by-side photos, Own slide/Group with, moves, leave off, a missing price blocking, off/on
  surviving a reload). The Luca example re-rendered: 7 slides, compared with the blueprint's Dior
  page.

**Pricing, on pick** (`ctPricePitch`, one item at a time, then the "also" products; nothing in
parallel, so Serper stays one request at a time):
- `ctProductFor` finds the item's **catalog product**: its saved `product_id`, else the catalog
  row for its link (`pcLinkInfo` + `catalogMatchForLink`, then brand + sku), else (no link) same
  brand and same name. None: a **new catalog product** is made, priced the normal way: Apify
  (`extractInfo`) for a non-blocked brand with both links and an Apify key, then the Google lookups
  (`lookupLinkPrices`, the same as Perfect conditions) for whatever is missing, and saved with the
  card's figures (`ctFigures`: détaxe, sale, profit).
- **Our price** (user rule, 2026-12-24; `ctRulePrice`): an item shown against a market price
  (`ctNeedsMarket`: a market brand, In store only, Archive) is the client price, **10% under its
  market price** (user, 2026-12-27, the same `LB_MARKET_OFF` as the card and lookbooks; it was the
  Hub price + 10% before). With no market price yet (download waits for one anyway) it's the Hub
  price (`hub_price` = the product's `sale_price`, else `scSuggestedPrice` at today's rate,
  `ctRowPrice`) + 10% until there is one. An item shown against retail is **5.3% off UK retail**,
  unchanged (its market price isn't used: it's not on the slide and could be above retail). All to
  the nearest £5 (`ctRound5`, ends in 0 or 5). "We can also get" products by their brand the same
  way (`ctAlsoPrice(r, rate, market)`; no UK retail: the Hub price to the nearest £5). A typed price
  stays ("Use it" goes back to the rule); a new UK retail or market price typed on the review
  screen (an item's or an "also" product's) moves an untyped price with it. Opening a pitch puts it
  on the rule (`ctApplyRule`, not a posted pitch). The catalog's sale price is never changed. A
  warning when our price isn't below the price it's shown against (a typed one, or the Hub + 10%
  fallback). Tested headless 2026-12-27 (11 checks: Goyard with and without a market price, LV
  against retail, In store only, a typed price, both "also" rules, the notes, typing a market price
  for an item and an "also" product).
  **Comparison** = UK retail, except brands in Settings → Pricing → "Compare with market price"
  (`#setMarketBrands`, `localStorage` `kickbros_content_market_brands`, default "Chanel, Goyard,
  Hermès"), which use the product's `market_price`. In store only / Archive show that word as Retail
  and always show the market price too (`ctPriceRows`). Each item can be switched per pitch
  (`it.compare`).
- **Market price from Google Shopping** (user, 2026-12-24): when a pitch is priced (pick, or
  "Check the prices again"), every item and "We can also get" product shown against a market price
  whose catalog product has none gets `mktLowestNew` (one search each, one at a time,
  `ctFindLowestNew`), saved to the catalog with its source; one already there is never replaced.
  The review screen says where it came from (`it.market_from`, "From Google Shopping, lowest new:
  £1,499.99 at astyla (…). Check it's this item.") or that none of your sellers list it; a
  "Lowest new price on Google Shopping" button on each market price runs it again. Google's answer
  changes between searches: live, the first in-app search for the Saint Louis PM had none of
  astyla's new listings and gave StockX's £2,528; the same search a minute later gave astyla's
  £1,499.99. A market price the catalog changes drops the note (`ctApplyRule`, `ctApplyProduct`).
- **Editing** on the review screen: a market price is saved to the **catalog product**
  (`ctSaveMarket`, `market_price` + source "Content, <date>" when typed, the seller when it came
  from Google Shopping); our price, retail and everything
  else are saved to the **pitch only** (`it.our_typed`), never the catalog, trips or other posts.
  "Open in the catalog" / "Find a market price (Suggest / eBay)" open the product sheet
  (`openProductDetail(entry, 'content')`); closing it re-reads the product (`ctAfterProductModal`).
- **"We can also get"** (`ctSimilarFor`): 2 to 3 catalog products of the same brand with a photo
  and a price (same kind of thing first: bag, shoe…), never one already in the pitch; fewer than 2:
  the scout's `similar` links are priced the same way and become catalog products too. On the
  review screen each can be removed, or another same-brand catalog product added (3 at most).
  **Each one's our price and market price can be edited there** (user, 2026-12-24): our price is
  the post's only (`a.price_typed`, then "Use it" goes back to the usual price); market price is
  saved to the catalog product like an item's. An entry keeps `market_price` and `uk_price` from
  the catalog (`ctAlsoEntry`, refreshed by `ctApplyRule`). **The strip tile shows only the name and
  our price, never the market or retail price** (user, 2026-12-24, after a version that showed
  "MARKET £X" there). A warning when our price isn't below the market price (market-price brand)
  or UK retail (`ctAlsoCompare`), or when an entry has no price (the strip leaves it out).
  Each keeps a copy of the product's photo; opening the review screen swaps in the catalog's
  current photo when it has changed (`ctSyncAlsoPhotos`, not for a posted pitch).
- **No black bars** (user, 2026-12-24: a screenshot's dark status bar showed in the strip).
  `ctContentBox` finds dark bars along a picture's edges (the edge row 90% one colour of 40 or
  under, within 12; the rows after it 70% that colour, so a status bar's clock doesn't end it; 30%
  a side at most), and `ctFit` keeps every crop inside them, with focus and zoom spots still
  fractions of the whole picture (nothing saved moves). So player photos, Our photos and the
  cover never show letterboxing. A strip tile (`ctCleanProduct`) also trims a plain background
  around the product, skips a hairline along an edge, and fills the tile with that background's
  colour, or, for a photo with no plain background, fills the tile with the photo. Checked on
  every catalog photo, the pitches' photos and Our photos: only the screenshot (and photos already
  replaced) had anything cut.
  **No repeats** (2026-12-24, the example issue: four Goyard slides all showed the same three
  bags, and the Cisalpin's strip had "Goyard Cisalpin"): never a product another slide's strip
  already shows, nor the same name twice, nor another row of a pitch item (the catalog has a row
  per trip purchase): same sku, same name, same brand with the same UK and FR prices, or the same
  model by `titleIsProduct` (so another colour of it too; another size, e.g. Jouvence PM for a
  Jouvence MM, still counts as different). Later slides of one brand can end up with fewer than 2,
  so no strip.

**Download is blocked** (`ctBlockers`, listed on screen) by: a comparison price missing ("Market
price: to confirm" / UK retail missing), our price missing, no items, over 20 slides, a photo that
didn't load, or the fonts not loaded. **Warnings** (`ctWarnings`, don't block): two items showing
the same crop of the same photo, and Our photos short for the closing slide (empty, no photos of a
brand, under 6, other brands used to fill).

**The slides** (`ctDrawSlide`, drawn by hand on a 1080x1350 canvas, `CT_THEMES` dark/light,
`ctTheme` remembered in `kickbros_content_theme`). Matched against the blueprint (the user's first
issue, Luca Williams-Barnett) by rendering that issue through the app and laying each slide beside
the blueprint page; the blueprint images are in the gitignored `design/blueprint/` (a player's
photos, never committed).
- **Two sizes, 4:5 and 9:16** (user, 2026-12-24: "these have to be 9:16 and 4:5 version we can
  choose when we download"). The review screen's second switch (`#crFormatSeg`, "4:5 post" /
  "9:16 story", `ctFormat` `feed | tall`, remembered in `kickbros_content_format`) sets the
  previews, the Download/Share buttons ("Download 9:16 slides (.zip)") and the zip's name.
  **9:16 (1080x1920) is its own layout, not the 4:5 design with something around it.** A first
  version centred the 4:5 slide and filled 285px above and below with the background; the user
  said "i want the 9:16 to actually be adjusted not just blurred to make it bigger". Now
  `ctDrawSlide(ctx, s, p, theme, A, format)` sets `ctF` (`CT_FRAMES.feed` / `.tall`: `h`, `head`
  70, `foot` 490): the header moves down `head`, every footer item (credit, logo, "Prices subject
  to change", the cover's name block, the closing box and disclaimers) down `foot`, and the middle
  is laid out again: item slides use `CT_LAYOUT.fullTall` / `.stripTall` (photo 498x1150, or 1016
  with the strip; price type and box a bit bigger; strip tiles 120; up to 3 italic lines under the
  name, smaller rather than cut), shared slides give the photo the extra height and grow the
  circles, rows and boxes, the closing slide puts 4 to 6 photos two across, and the cover fills
  the taller slide with the photo, the masthead and cover lines where they are and the name block
  at the bottom. The cover's "Move the photo down" is kept per size (`cover.drop` for 4:5,
  `cover.drop_tall` for 9:16, none until set; the slider edits the one for the size chosen, so the
  review is rebuilt when the size changes): the photo is shown bigger on 9:16 and the head lands
  elsewhere (Luca: drop 0.1 on 4:5, and on 9:16 his face is clear with none). The background
  (`ctBackground`, `ctBlurred(img, tall)` in 9:16's shape) fills the slide. Photo rects returned
  for tapping are in that size's pixels (`ctFitMap` keeps `fh`). **A change to one size's layout
  must leave the other alone**: the 4:5 slides came out pixel for pixel the same as before (Luca,
  both themes). Tested headless with the synthetic pitch: 540x960 previews, a 1080x1920 zip with
  the same files, the taller item photo (a tap at 1150 of 1920 is on it, on 4:5 it's below the
  photo), the slide background at the top and bottom, the cover's per-size setting, the choice
  kept after a reload.
- Fonts: **EB Garamond** (serif: masthead, names, cover lines) and **Anton** (the player's name and
  prices) from Google Fonts, loaded only when Content opens (`ctLoadFonts`), plus Inter. Checked by
  finding a loaded `FontFace` (`ctFontFaceLoaded`), not `document.fonts.check`, which says true for
  a font that never loaded; not loaded = download blocked.
- **Cover styles** (user, 2026-12-28: "i want a choice of style", after three drafts): Classic
  (`ctDrawCover`, below), **Matchday** (`ctDrawMatchday`: black title band with the crest and
  KICKBROS in Anton, the photo under it, a cream "Team sheet" card of the pieces with "Every price
  inside →", the surname as big as it fits), **Gallery** (`ctDrawGallery`: paper in the dark/light
  theme, serif masthead, the photo framed with nothing on it, its own crop `cover.focus_print`, the
  name and "Inside" list underneath) and **Spotted** (`ctDrawSpotted`: KICKBROS up the left edge,
  up to 4 pieces ringed on the photo with a line to a label; `ctCoverSpot`: `it.cover_spot`
  `{x, y, photo}` placed by tapping the cover (`ctTapCover`), else the piece's circle spot when its
  photo is the cover photo, `false` = no ring; `ctSpottedItems` puts ringed pieces first). Matchday
  and Spotted look the same in dark and light. `cover.style` is the pitch's; none = this device's
  last choice (`kickbros_content_cover_style`, `ctCoverStyle`). The review screen's "Cover style"
  switch (`#crCoverSeg`) saves it on the pitch and rebuilds the cover's editor, which shows only
  that style's fields (Classic's cover lines and "Move the photo down", Gallery's Inside and crop,
  Spotted's top-right line and its rings list: choose a piece, tap the cover; No ring / Automatic).
  The preview sheet has the same switch (`#ctPvCoverSeg`): it draws with it (`ctCoverOverride`) and
  saves only the device's choice; "Pick this one" from there gives the pitch that style. `ctDrawSlide`
  draws the cover with `ctDrawCoverStyled`, which returns the photo's map for tapping. The three
  were drafted outside the app first and the app's covers came out the same as the drafts, pixel
  for pixel (Lamine and Thuram, 4:5 and 9:16). Tested headless (2026-12-28, 56 checks with "Run it"
  and the five options): each style saved, its fields, four different covers, Gallery's own crop and
  theme, rings tapped/none/automatic, 9:16, the preview's switch saving nothing until Pick.
- **Cover** (`ctDrawCover`, Classic): the photo full-bleed (cover photo and focus editable), the KICKBROS
  masthead on top, issue name + season strap, left and right cover lines with a soft shadow
  ("INSIDE"), "The pre-match fit of" + the name (fitted to the width), club · age, credit, KB logo +
  SWIPE →. **"Move the photo down"** (`cover.drop`, 0–0.3 of the height, `CT_COVER_MAX_DROP`): a
  4:5 photo can't be cropped lower, so with the head at the very top the masthead sat across the
  face (John Victor, first real test); the photo moves down, its bottom goes under the name, and the
  gap above is the same photo blurred, feathered in. The scout sets it too (task doc). The cover
  lines get a soft dark patch behind them (they sit below where the top shade has faded, and the
  gold italic line couldn't be read over a crowd).
- **Item** (`ctDrawItem`, `CT_LAYOUT.full` / `.strip` when it has 2+ "also" products): header
  strap with the page number, the photo (its own crop: focus x/y/zoom per item), a **circle zoom
  beside it** with a gold line to the spot (`it.zoom` {x, y, r}; tap the preview to move it,
  `ctTapCircle`), number + label ("01 · THE BAG"), the name (one line if it fits, else the brand on
  its own line, never "Goyard Boston / 45"), the line, "THE PRICE BREAKDOWN" (+ NEW SEASON pill),
  retail/market price in grey and **OUR PRICE** in the outlined box, the fact, the "We can also
  get" strip, credit, "Prices subject to change" (45%), KB logo.
- **Closing** (`ctDrawClosing`): "Sourced & similar", up to 6 **Our photos** (this issue's brands
  first, taken in turn; choosable), "Seen it on a player? We'll source it. / SEND US A MESSAGE",
  the disclaimer, @kickbrosofficial. `ctClosingPicks` takes one photo per item first (same brand +
  `item` text, case and accents ignored; a photo with no item counts as its own), then the issue's
  brands' other shots of an item already used, then other brands (new items first). Added
  2026-12-24: two photos of one Dior hoodie sat side by side.
- **No links on any slide.** The credit is the Instagram or TikTok icon (`ctIgIcon`/`ctTikTokIcon`,
  drawn) and the handle. **Natural colour** (per photo, on by default when the scout marked a
  filter): a per-channel 0.5/99.5% levels stretch (`ctNaturalise`). The background is the photo
  blurred (by downscaling, since canvas `filter` isn't in Safari).
- Photos come from the private bucket with `download()` (so the canvas isn't tainted); "also"
  product photos through `scLoadProductImage` (weserv fallback); a failed one is a blocker.

**Review screen** (`ctBuildReview`): previews at 540x675 (`ctRenderPreviews`, redrawn 250ms after
an edit), dark/light switch, the blockers list, then per slide every field: cover text and photo,
each item's name/label/line/fact/new season/kind/compare/prices/photo/crop/zoom/order/leave off,
"also" products, closing photos (or reset to automatic). **Caption** (`ctDefaultCaption`; no links;
editable, Copy, Reset): a football-magazine opening (user, 2026-12-24, `ctCaptionTop`) of **at most
30 words** (`CT_CAPTION_WORDS`): "THE MATCHDAY ISSUE #1 ⚽ PLAYER, CLUB", the hook, then "The team sheet:
Goyard, Dior, Chanel and Prada. Nine pieces, every price inside. Swipe ➡️" (brands in slide order).
Over 30, the hook goes, then the brands are cut to three "and more". Then, unchanged: "Seen it on a
player? We'll source it. Send us a message.", a 📸 credit per handle, and "Prices subject to
change. KickBros is not affiliated…". A caption already edited on a pitch keeps its text.
**Issue number** (`ctIssueNo`, `#crIssueNo` above the caption): typed (`post.issue_no`), else one
after the last posted post (each counting as its saved number), so the first is #1. Typing a new
one rewrites a written caption, or swaps just "#<old>" in an edited one. Mark as posted saves it. Saved 700ms
after the last edit (`ctQueueSave`) to `content_pitches.items`/`cover`/`post`/`caption`.
- **Download**: a zip (`KickBros <player> <dark|light> <4x5|9x16>.zip`, JSZip) of `01-cover.jpg`,
  `02-<item>.jpg`…, `NN-sourced-and-similar.jpg`, JPEG 92%. **Share** (phones, `navigator.share` with
  the files) shows only where file sharing works on a touch device.
- **Mark as posted** (asks first): pitch `posted`, its post idea "Posted" with the post's title,
  `content_items` rows get UK price / our price / "Used in post", the built sightings "Used in
  post", then the sheet is pushed.

**Our photos** (`#ctOurOverlay`): our own item photos (no KickBros card needed in shot: user,
2026-12-24), for the closing slide, tagged by brand (tidied to the app's spelling, `ctBrandLabel`) and item. Uploaded as
JPEG, 1600px long side, to the private `our-photos` bucket; re-tag, delete (row and file). Never
brand or scraped photos.
- **Added in bulk** (user instruction 2026-12-23: "an album or a zip, not one by one";
  `ctOurAdd`/`ctUploadOur`): "Choose photos" takes any number from the library, "Upload a zip"
  takes zips (JSZip, `mpLoadJsZip`), and on a computer both can be dropped onto the sheet. Two
  uploads at a time. The brand is optional: a zip folder named after a known brand tags its photos
  (`ctTagFromPath`: `Goyard/…`; the folder under it is the item, `Chanel/Classic Flap/…`), so does a
  file name with a brand in it (`lv_keepall.jpg`; whole words only, `ctBrandIn`, from `BRANDS`,
  `GENERIC_BRANDS`, brands already used and `CT_BRAND_ALIASES` LV/YSL/BV/VCA), else the brand typed
  in the sheet, else none yet.
- **No brand yet** is `brand = ''` (the column is `not null`, so no SQL change). Those photos are
  listed first with one field to tag all of them or the ticked ones (`ctTagOur`), and the closing
  slide only uses them after every tagged photo.
- **The same photo twice is added once**: a photo's file name is the first 32 hex of the original
  file's SHA-256 (older uploads kept their random names). A file already in the bucket from a batch
  that stopped part-way counts as uploaded. A photo that can't be read (HEIC outside Safari, a
  broken file) is listed and skipped; Supabase refusing (no bucket/table, a policy) stops the batch
  with the setup message. Tested headless with synthetic images and a fake Supabase (31 checks).

**The Backlog sheet** (`supabase/functions/content-sheets/index.ts`): the Hub is the source of
truth and the sheet a **one-way mirror**, except Players and Sources, which the user edits in the
sheet and the scout reads. `GET` → `{ fn, version, google, sheet }`. `POST {action:"push"}`
rewrites Sightings, Archive, Items, Post Ideas and Celebrities from Supabase (each tab's old
contents saved to `content_sheet_snapshots` first, newest 20 kept) and appends new Watchlist
players; `pull` reads Players + Sources; `import` (`dry_run` true by default) is the first load of
every tab into empty tables. Start Here, Weekly Runs and Players' "Sightings so far" formula are
never touched. The app pushes after pricing and after Mark as posted (`ctSheetPush`, message in
`#ctSheetMsg`); the scout pulls at start and pushes at the end. **The Google key and the sheet's ID
are only Supabase function secrets** (`GOOGLE_SERVICE_ACCOUNT` = the whole JSON key,
`BACKLOG_SHEET_ID`), never in the repo or the page: the repo is public. Errors: 503 `no_keys`, 502
`google_failed`, 500 `db_failed`.

**The weekly scout** (`scripts/content/scout.mjs`, steps in `docs/content-scout-task.md`, the
prompt for a Claude Code **cloud** scheduled task, Wednesdays 10:35 UK, not created yet; "Run it"
runs the same steps on GitHub): Claude does the looking and
identifying; the script does the plumbing (`start [--limit N]`, `fetch` Instagram via Apify's
`instagram-post-scraper`, `images` Google Images via Serper with agency/stock sources blocked
(`AGENCY_RE`), `search`, `page`, `save`, `finish`, `status`). Working files are in
`~/.kickbros-content/<run>/` (other people's photos: never in the repo). Pool topped up to 21
available pitches; unpicked after 4 weeks → archived. Names only from the account, tags or caption,
never a face. Each slide in `posts.json` carries its own `tagged` handles (a club's "fits" carousel
tags one player per slide; the first test run read the whole post's tags and couldn't tell who was
on which slide), and `fetch --reuse` rebuilds `posts.json` from the run's Apify datasets
(`apify_datasets` in the state file) for free. Env: `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
`APIFY_TOKEN`, `SERPER_API_KEY`.

**"Run it"** (user, 2026-12-28: "a run it button that will look for more players and pictures…
a how many players button"). `#ctRunBtn` next to Pool opens `#ctScoutOverlay`: how many players
(1 to 15, − / +, the last choice remembered in `kickbros_scout_players`), the last run's time and
cost (`ctScoutEstimate`), then "Find N players". It dispatches **`.github/workflows/content-scout.yml`**
with the GitHub token from Settings (the one "Update now" uses; it needs "Actions: read and write")
and inputs `players` and `request` (a UUID, kept in `kickbros_scout_request`). It never writes a run
row itself.
- **The job** (`scripts/content/scout-ci.mjs`): `open` checks the secrets and inserts the
  `content_runs` row with `details.request`, `players`, `source`, `stage` (missing secrets: a failed
  row saying which); Claude Code (`npm i -g @anthropic-ai/claude-code`, `claude -p`) runs the
  scout from `docs/content-scout-task.md` with `start --players N --run <row id>`; `check` reads
  Claude Code's stream-json and keeps **every step** (`details.trace`, up to 400 lines, inputs
  shortened, token-looking text blanked) and `details.claude` (outcome, turns, minutes, steps,
  refused); `close` (always) marks a row still `running` failed with the reason (cancelled / out of
  time / Claude Code didn't run, its words, e.g. an invalid token).
- **Claude Code's tools are limited** (`--allowedTools`): Bash only for `node
  scripts/content/scout.mjs …`, Read of `./docs`, `./scripts` and `~/.kickbros-content`, Write/Edit
  in `~/.kickbros-content` only, Glob, Grep; anything else is refused (and counted). Auto mode
  refused an earlier version that switched permission checks off and kept no record of what Claude
  did; don't go back to that.
- **The repo's Actions logs are public**: the log gets counts only ("scout search ×20, Read ×80"),
  never a key, player, post or query; the steps themselves are on the run row, which only the Hub
  reads ("What the scout did (N steps)" on the run card, read from `details->trace` when opened).
- `start --players N` makes N pitches whatever the pool holds (the 21 target is only for a plain
  `start`), and `--run <id>` uses the job's row. The scout updates `details.stage` as it goes
  (`setStage`: reading the players and sources, Reading Instagram, Looking at N photos, Identifying
  and linking the pieces, Saving N pitches, Done/Failed); `finish` keeps the other details.
- **The run card** (`ctRenderRunCard`, `ctScoutState`): "Starting the scout" until the job's row
  appears (12 minutes, then "The scout hasn't started" with a link to the workflow and Dismiss),
  "Scout running · started 20:15 · 5 players" with its stage and a moving bar, then the last run
  (pitches added of asked, cost, summary, steps). Run it is off while one is starting or running
  (another device's too: the newest run is read before dispatching). `ctScoutWatch` reads the
  newest 6 runs every 15s while one is going (`CT_RUN_COLS`: no trace), and when it ends the pool
  is read again (new pitches, today's options topped up). A row "running" for 3 hours is treated as
  dead. One run at a time on GitHub (`concurrency`), 150-minute limit.
- **Setup, once**: three repository secrets (GitHub → the repo → Settings → Secrets and variables →
  Actions): `APIFY_TOKEN`, `SERPER_API_KEY` (the scout's own keys) and `CLAUDE_CODE_OAUTH_TOKEN`
  (in a terminal on the laptop: `claude setup-token`, sign in, copy the token it prints; it lasts a
  year and uses the Claude plan). `SUPABASE_URL` and `SUPABASE_ANON_KEY` are already there for
  scan-trips. The GitHub token in Settings must allow Actions read and write (it does for Update
  now).
- **Tested** (2026-12-28): the app headless with GitHub and Supabase faked (no token, dispatch
  body, starting/running/done with the pool re-read, the steps list, a 404, a run that never
  started, another device's run, a failed run's reason); `scout-ci.mjs` and `start --players --run`
  against a fake PostgREST (missing secrets, a bad number, the prompt, a stream with a refused
  command and a key in a query, a cancelled job, a Claude Code that never ran). **Not run on GitHub
  yet**: it needs the three secrets.

**First real test run, 2026-12-22** (`--limit 3`): 45 posts read for $0.12 of Apify, 21 scout
searches; 2 pitches (Lamine Yamal's LV Vagabond Hobo M14018, John Victor's LV Dopp Kit M46354), 19
sightings (16 "Needs photo"), 11 new Watchlist players, sheet pushed and read back. Lamine's pitch
was then picked and priced in the real Hub (8s: £2,340 / €2,600 from Google, LV being blocked) and
both themes downloaded. Note: LV has two bags called "Vagabond Hobo" (£2,340 / €2,600 and £3,150 /
€3,500); Shopping's listings for that name disagree, so check a Content price against the code.

**Setup, once** (the user's own accounts; nothing secret in the repo):
1. Run `migration/content.sql` in the Supabase SQL editor.
2. Google Cloud: a project, enable the **Google Sheets API**, create a **service account** (no
   roles needed), add a JSON key. Share the Backlog sheet with the service account's email as
   **Editor**, and make sure the sheet is shared with the two of them and the service account only
   (General access: Restricted, not "Anyone with the link").
3. Supabase → Edge Functions → Secrets: `GOOGLE_SERVICE_ACCOUNT` (the whole JSON file's contents)
   and `BACKLOG_SHEET_ID` (the part of the sheet's link between `/d/` and `/edit`). Deploy
   `content-sheets` (Via Editor, exactly that name; "Verify JWT" off if the anon key is
   `sb_publishable_…`). Check: opening `<supabase url>/functions/v1/content-sheets` shows
   `"google":true,"sheet":true`.
4. Check and first import, from a terminal with `SUPABASE_URL`/`SUPABASE_ANON_KEY` set:
   `node scripts/content/scout.mjs sheet` (says whether the function, key and sheet ID are there),
   `node scripts/content/scout.mjs sheet --import` (dry run: counts per tab, nothing written), then
   `... sheet --import --real`. The import fills only empty tables, so a second run changes nothing.
5. For "Run it": the three GitHub secrets in "Run it" above. (A Claude Code cloud scheduled task
   is the other way to run it, e.g. weekly: it needs the GitHub account connected to Claude, an
   environment with the four env vars and network access to api.apify.com, Instagram's CDNs
   (`*.cdninstagram.com`, `*.fbcdn.net`), google.serper.dev, the Supabase host and image hosts. None
   exists yet: the runs so far were done by hand.)
6. Upload our own photos to Our photos.

**Tested** (2026-12-22, headless Chromium, fake Supabase/Storage, a stubbed content-sheets and
Serper, synthetic players "Test Player One…Five" and generated images; 80 checks): SQL note,
tile, options (different players, priority, stale left out, same after reload), pick, pricing
(Goyard with no links → catalog product, Gucci matched by link, Prada priced through Serper into a
new product with both links, also-products from the catalog), blockers and refused download, market
price to the catalog / our price to the pitch, warnings, edits, reorder, tap to move the circle,
fonts, both zips (names, 1080x1350), caption, leave off/add back, posted (sheet rows and push),
pool/archive/pin, skip, Our photos upload and delete, the Settings field. The scout script against
a fake Supabase/Apify/Serper (39 checks), the sheet function under Node with Google stubbed, the SQL
on PGlite. The blueprint issue rendered through the app and compared by eye with the blueprint
(dark and light). **Not run live**: no Google, Apify or Serper keys on the machine that built it;
the real 3-pitch test run is the user's next step.

**Not built**: the blueprint's p03 (a collection as a stacked list) and p05 (two brands side by
side, "On his feet"): shared slides are one brand only and use the p04 layout. Video is out
of scope.

### Works the same in any country (and on a slow phone connection)

**O2 mobile data blocks `google.serper.dev` (found 2026-12-01, in Paris on O2 roaming).** O2
(Telefonica UK, which EU roaming data is routed through) rewrites the DNS answer for any name
starting with `google.` to Google's SafeSearch address `216.239.38.120`, which serves a
google.com certificate, so every Serper call from the phone failed ("Couldn't reach Google for the
FR and UK price"). Confirmed from a Mac on O2: plain DNS (even when asking 1.1.1.1/8.8.8.8 on port
53) gave 216.239.38.120, DNS over HTTPS gave Serper's real `34.111.29.75`. This was very likely
also the Lens "Load failed" below, and the "randomly struggled to pull any prices" in Paris. So
every Serper call goes through `serperSend` (Lens too, via `lensPost`), which tries routes one
after the other: `direct` (google.serper.dev), `relay` (the `lens-proxy` Supabase function, v2,
which forwards `lens`/`search`/`shopping`/`images`), then `alt` (`scrape.serper.dev`: same IP and
`*.serper.dev` certificate, not rewritten; Serper doesn't document these endpoints there, so its
answer only counts if it has `searchParameters`, or for an error a JSON `message`, and the route
is dropped for the session otherwise; never checked with a real key). The route that got through
goes first for 6 hours (`localStorage` `kickbros_serper_route`). A v1 relay is recognised by its
400 "url must be an https image link" to a search (no Serper call, no credit) and still used for
Lens. When nothing gets through, `serperRouteProblem` says whether the network blocks Serper and
what's missing (update/add lens-proxy, JWT, no Supabase), shown in `#lookupRetry` and the Lens
error. **Settings → "Searching on mobile data"**: "Test this connection" (no credits: a made-up
key to both Serper hosts, a GET to the relay, which v2 answers with `{ relay, version: 2 }`),
"copy its code" (the relay file fetched from the site or raw GitHub when Settings opens, so Safari
allows the clipboard write from the tap), and a link to the project's Edge Functions page. The
deployed relay must be **v2**, or prices only work on the blocked network through the
undocumented `alt` route. **v3** (2026-12-12) adds `{ endpoint: "wa-invite", codes }` (no Serper key) for
the Marketplace's group names: it reads each `https://chat.whatsapp.com/<code>` page and answers
`{ names: { code: name | "" | null } }`, at most 25 codes, nothing logged. Everything else is v2's;
until v3 is deployed the Groups pane keeps the message labels for links the script hasn't named. Tested headless with google.serper.dev made to fail and the relay
stubbed; the v2 relay was run under Node with Serper's fetch stubbed (this Mac is on O2 too).
**The function's name:** a Supabase function's address is the name it was first created with
(renaming it in the dashboard keeps the address). The live one was created as `lens-proxy-ts`, so
the app's calls to `lens-proxy` all 404'd although the relay itself was fine. The app now accepts
any of `RELAY_FN_NAMES` (`lens-proxy`, `lens-proxy-ts`, `serper-proxy`): after a 404 it GETs the
others once per session (`relayFindOther`) and remembers the one that answers
(`kickbros_relay_fn`). Verified 2026-12-01 against the live `lens-proxy-ts` from a Mac on O2
(google.serper.dev genuinely blocked): GET gives `{ relay: "serper", version: 2 }`, a search with a
made-up key comes back as Serper's own 403, and a headless check found the function by itself and
sent every search after that through it.


Reported: on a Paris trip the app "randomly struggled to pull any prices". Audited 2026-11-28:

- **Nothing reads the device's language, timezone or region.** No `navigator.language`,
  `resolvedOptions()` or bare `toLocale*()`: every number/date format names `en-GB`/`en-CA`, and
  "today" for trips is `Europe/London` explicitly. Prices are fetched server-side (Serper, Apify),
  so the phone's own IP never reaches a brand site. Tested headless: the same Dior (UK and FR link)
  and Burberry checks under `en-GB`/`Europe/London` and `fr-FR`/`Europe/Paris` sent byte-identical
  Serper and Apify requests and filled identical prices.
- **Every Serper call sends explicit `gl`/`hl`.** `serperLookup` now takes the side from its
  caller (`'uk'` → gb/en, `'fr'` → fr/fr, plus the existing English-Google FR retry) instead of
  guessing from the link's text, and `serperImageSearch` sends gb/en (it sent none, so Serper's US
  default applied). Lens sends gb/en-GB/United Kingdom (see Search by image).
- **Apify does NOT set a proxy country, on purpose.** `runApifyScrape(url, token, 'GB' | 'FR')`
  still takes the side but doesn't send it. Tested live 2026-11-29 on the account's Apify FREE
  plan: its datacenter proxy group (`BUYPROXIES94952`) has no GB or FR addresses, so every run
  with `apifyProxyCountry` failed with `ERR_TUNNEL_CONNECTION_FAILED` and only the retry without a
  country worked, a wasted run per side. Without a country the scrape is always from the **US**
  (3 runs, 3 US IPs), so it's not random, and brand pages still gave the right £ and € prices
  from there (see the live table in UPDATE.md). The `RESIDENTIAL` group does give real GB/FR IPs
  (confirmed), but it's billed per GB from the Apify credit, so switching to it is the user's
  call, not a default. The two sides are caught separately, so one failed scrape no longer throws
  away the other side's result.
- **Scrapes retry.** Live 2026-11-29, a side failed at random while the other loaded at the same
  moment (Balenciaga `ERR_HTTP2_PROTOCOL_ERROR`; Prada and Moncler an empty result). Each run
  now allows `maxRequestRetries: 3` inside Apify (the actor rotates its session), and a result
  with an error or no price of any kind gets one more run before the Google fallback. Our own
  timeouts, dropped connections, runs Apify ended `TIMED-OUT`, and pages that answered 403
  ("Request blocked") aren't re-run. **Gucci 403'd every Apify run late on 2026-11-29** (8 of 8),
  after giving prices earlier the same day, possibly because of that day's volume of test runs;
  it's still scraped, but if it keeps 403ing it belongs with the blocked brands. The run cap is
  `timeout=90` (was 60: Moncler/Goyard plus actor start-up went past it and came back
  `TIMED-OUT` with nothing; given 90s, Moncler's FR page gave "1.390,00 €"), with a 130s
  `netFetch` limit. `pageFunctionSource`'s wait for a price now also knows the French form with
  the sign after the number (`\d\s?€`) and waits up to 15s: before, on French pages it never
  saw the price appear and always sat out the full wait. Strict Shopping matching (below) means a failed scrape
  is no longer quietly papered over with a loosely-matched price, so this matters.
- **Goyard doesn't price through the scrape** (live 2026-11-29): its pages have no JSON-LD price
  and no price in the text the scraper sees from Apify's US connection, and the UK run sometimes
  times out; Google shows no price either. Goyard redirects by visitor country (checked with
  curl from the UK: `eu_fr`/`gb_en` both 302 to `uk_en`), so a UK/FR residential proxy is the
  likely fix; it's untested because it's paid per GB. Until then Goyard gets its links and the
  user types the prices. So Goyard is `scrapeBlocked` (not a 403: scraping just never got a price
  and a check took up to 200s of retries and timeouts); it gets its links at once and Google only.
- **Timeouts and one retry** (`netFetch`): Serper 20s per attempt plus one retry (still strictly
  one request at a time, the retry waits for the first to end); Frankfurter 15s + retry; Apify 100s
  (a scrape takes up to the actor's 60s), retried only after a dropped connection, never after a
  timeout. A Serper request that fails both attempts bumps `serperNetFailures` and is logged in
  `serperLog`; when a check ends with a blank price and failures during it, the card shows
  `#lookupRetry`, "Couldn't reach Google for the FR price. Tap to retry.", which re-runs the same
  lookup (it skips sides that already have a price). An empty field without that message still
  means every method ran and found nothing.
- **Missing keys are said on the card** (`#keyWarn`, `updateKeyWarn`): no Serper key ("Add your
  Serper key in Settings…"), no Apify key for a scraped brand (it now goes through
  `showManualMode(..., scraped = true)` and gets its prices from Google instead of bouncing to
  Settings with nothing looked up), and no Supabase ("Not saved to the catalog"). Without Supabase,
  or when the insert fails, a check gets a `local-N` id (`isLocalId`; `updateCatalogEntry` skips
  them) and the lookups still run. Before, `showManualMode` returned before any search when the
  insert failed, so a phone without Supabase keys showed blank fields and nothing else.
- **"Set up another device"** (Settings): a sheet with two choices (`#setupSeg`). It opens on
  "Computer" on a touch device (a phone can't scan its own screen) and "Phone" otherwise.
  - **Phone (QR code)**: `<app url>#setup=<base64url JSON>` with every saved key (`SETUP_KEYS`) and
    a 30-minute `exp`, drawn as a QR code (qrcodejs 1.0.0, cdnjs, loaded on demand, error level L).
    This plain link is never copied or shared, since it holds the keys readably.
  - **Computer (link)** (user instruction 2026-12-10: a PC can't scan a QR): `#setup2=<base64url
    of salt(16) | iv(12) | AES-GCM ciphertext>`. The ciphertext is `{ v: 2, exp, k }`, with the
    key made by PBKDF2-SHA256 (600,000 rounds, `SETUP_PBKDF2_ITER`) from an 8-character code
    (`SETUP_CODE_CHARS`, which has no 0/O/1/I/L, so about 40 bits). The code is shown big on the
    sending screen and never sent. "Share or AirDrop…" (`navigator.share`, only where it
    exists) and "Copy link" send the link alone, so it's safe to email or message it to yourself.
    The code and link are made once per opening of the sheet, so reopening it makes a new pair.
  - The fragment is never sent to a server. On load, `readSetupLink` runs before the saved keys
    are read, and strips the fragment with `history.replaceState` first.
    - A `#setup=` link (if valid and not expired) saves the keys, and the page opens on Settings
      saying what was added.
    - A `#setup2=` link keeps its bytes in `lockedSetupBytes`, opens Settings, and shows
      `#setupUnlock` ("Type the code shown on the other device"). `unlockSetup` decrypts it; a
      wrong code fails AES-GCM's check. It then checks `exp`, saves the keys, puts the
      "Keys added…" message in `sessionStorage` (`kickbros_setup_done`), and reloads, so every
      field and the Supabase client start from the new keys.
  - A setup link pasted into a tab that already has the app open only changes the fragment, so
    there's no page load. A `hashchange` listener reloads for `#setup`/`#setup2`; before that, a
    pasted link did nothing.
  - Both kinds are time-limited, not truly single-use: that would need a server.
  - Tested headless (Chromium as an iPhone sending, a fresh desktop context receiving): right
    code, wrong code (the one from a reopened sheet), short code, expired, damaged, an old
    `#setup=` link, and a link pasted into an open tab. The link never contains a key in clear.

### Tokens

Apify (`kickbros_apify_token`), Serper (`kickbros_serper_token`), the Supabase project
URL/anon key (`kickbros_supabase_url` / `kickbros_supabase_anon_key`), and a GitHub
fine-grained PAT (`kickbros_github_token`, "Actions: read & write" on this repo only — used
solely to dispatch `scan-trips.yml` from the "Update now" button, see below) all live in
`localStorage` only, entered by the user in the settings panel. This repo is **public** —
never hardcode a real value for any of these into `index.html`, the migration script, or a
commit. (The Supabase anon key is safe to expose client-side by Supabase's own design — access
is controlled by the `products` table's row-level-security policy, not by keeping the key
secret — but it's still kept out of the committed source rather than hardcoded, for
consistency with the other tokens and in case the policy is tightened later.)

### "Plan next trip" (Trips tab → `#planTripBtn`)

Scans for the cheapest valid 24-hour Paris trip: land by 11:00, one night, hotel on Rue
Saint-Honoré between Place de la Concorde and the Louvre, fly back 21:00–23:59 the next day.

**A day with flights must never look like a day without them.** The scan used to keep only offers
inside those time windows, and the app then said a day had no flights fitting them. That was
false in practice: every Luton–CDG Monday had plenty of flights, all rejected because the Tuesday
evening return leaves at 20:45, 15 minutes before the window (confirmed live with `--debug-offer`,
and a picked-days scan of four Mondays saved nothing at all). So on explicit product instruction:
- `pick_best_offer` keeps one offer per route and date on every run: whichever is closest to the
  windows (`offer_time_miss`, minutes outside), cheapest on a tie. An offer that fits always wins,
  so results for days with a fitting flight are unchanged. It's closest rather than cheapest
  because the cheapest offer on those same Mondays returned at 10:15 the next morning.
- "Closest" has a hard limit, also on explicit product instruction: an 8pm return is fine, an
  afternoon one must never show. So a return earlier than `EARLIEST_SHOWN_RETURN` (20:00), or a
  landing after 11:00, isn't kept however close it is. Without this limit the first real run saved
  flights about 7 and 29 hours outside the times. A day whose only flights are like that shows no
  card rather than a bad one. Slack on the landing was never asked for, so it gets none.
- `isFlightCloseEnough` applies the same limit in `loadFlightPrices`, because rows saved earlier stay
  in the table until their day is scanned again. It checks the landing's date too: a connection
  landing the next morning has a clock time that looks fine on its own.
- `flight_prices` has no "fits" column and needs none: `flightTimeNote` works it out client-side
  from the stored times, marks the card "Closest available: ...", and `compareTrips` sorts fitting
  trips first. `LATEST_LANDING`/`EARLIEST_RETURN`/`EARLIEST_SHOWN_RETURN` there must match the
  workflow's default windows and the script's constant.
- The app must not claim no flights exist. A picked day with no row it can show only says "No
  prices saved within your times". If a scan gets nothing usable for a day, `scan_summary_message`
  writes that to `scan_progress.message`, worded around what the search saw (other times and
  airlines Duffel doesn't carry can't appear, and a single-route probe can legitimately return 0
  offers), and the app shows it on finish.

Which days get scanned depends on how the scan was started:
- **The weekly scheduled run**: outbound **Mon/Tue/Wed only** (`VALID_OUTBOUND_WEEKDAYS` — not Thu,
  since Thursday would put the return on Friday, which the original pattern banned; the original
  spec's own wording conflicted on this, resolved by dropping Thursday from the outbound set).
- **"Update now"**: **Mon–Thu**, always as exact days in the workflow's `dates` input → `--dates`:
  the days picked in the screen's calendar, or with none picked every Mon–Thu in the next 45 days.
  Mon–Thu is an explicit product rule that overrides the old no-Friday-return ban for this feature.
  `ALLOWED_OUTBOUND_WEEKDAYS` in `index.html` is the single source for it, driving the calendar
  (`isPickableDay`, Fri–Sun can't be tapped), the results filter (`isDayInScope`) and what gets
  scanned (`updateNowDays`). `--dates` itself takes any date, so a manual `workflow_dispatch` isn't
  limited by this. It stays a 1-night trip, so a picked day always means "fly out this day, back
  the next". The scheduled run stays on Mon/Tue/Wed: "Update now" is the manual tool, and flights
  are paid per search (6 per day scanned). So a Thursday has no prices until "Update now" scans
  it, and afterwards just ages (the "Last updated" label shows how old) until scanned again.

**This is entirely server-side — do not try to call Duffel or scrape Booking.com from
`index.html`.** Confirmed empirically: `api.duffel.com/air/offer_requests` sends no
`Access-Control-Allow-Origin` header on either an OPTIONS preflight or the actual POST, so
browsers block it outright. The hotel side has its own server-side requirement too — same
reasoning as the Apify scraper originally being ruled out for Dior/LV, just more so: it needs a
Python runtime and a key (`SCRAPFLY_KEY`) that must never reach the browser.

Both run in `.github/workflows/scan-trips.yml` (scheduled weekly, every Thursday 06:00 UTC —
cron `0 6 * * 4`, replacing an earlier every-3-days cadence — plus `workflow_dispatch` for an
on-demand run with optional `dates`/`target_month`/cutoff-time inputs, or triggered on demand
from the app itself via the "Update now" button below) via `scripts/scan_trips.py`, writing to
two Supabase tables the client only ever reads from. A run without `--dates` only covers
`ROLLING_WINDOW_DAYS` (45) days ahead — there's no separate monthly/third-month pass; the hotel
scrape stretches to the furthest picked day when there are `--dates`, and the calendar stops at
60 days ahead because `price_n_days=61` is the furthest that scrape has actually been run live.
Rows from an earlier scan that this run isn't looking at are left alone (not deleted, just not
refreshed) — `delete_stale_flight_rows` deletes `outbound_date=in.(...)` for **exactly the dates
scanned, never a min-to-max range**: picked days can be scattered, so a range would wipe every
unpicked day between them, and the weekly Mon/Tue/Wed run would wipe a Thursday picked earlier.
A day where any search failed isn't cleared at all (`failed_dates`): `duffel_search` returns `None`
for a failed search, distinct from `[]` for one that found nothing, so a rate limit can't wipe
good rows. Its retries also try again after the final wait, which they originally didn't: logs
showed searches giving up right after a 16s wait, when the next request a second later succeeded.

**Hotel rows are stored only for Mon/Tue/Wed plus any picked days, even though one scrape returns
every day in its range at the same cost.** The client reads `hotel_prices` without paging and
PostgREST caps an unpaged read at 1000 rows by default, so storing every day (18 hotels x 61 days
= 1098) would silently drop some rows, which shows up as a trip with its hotel missing and a
too-low "flight-only" total rather than as any kind of error. `loadHotelPrices`/`loadFlightPrices`
also only read from tomorrow onwards (`.gte(...)`) for the same reason, since past rows are never
deleted and would otherwise keep eating into that cap:

```sql
create table flight_prices (
  id uuid primary key default gen_random_uuid(),
  outbound_date date not null,
  return_date date not null,
  origin_airport text not null,        -- SEN / LTN / STN
  destination_airport text not null,   -- CDG / ORY / BVA
  outbound_departure timestamptz, outbound_arrival timestamptz, outbound_airline text,
  return_departure timestamptz, return_arrival timestamptz, return_airline text,
  total_price numeric, currency text default 'GBP', scraped_at timestamptz default now(),
  unique (outbound_date, origin_airport, destination_airport)
);
create table hotel_prices (
  id uuid primary key default gen_random_uuid(),
  hotel_name text, booking_url text, stay_date date,
  nightly_price numeric, currency text default 'GBP', scraped_at timestamptz default now(),
  unique (hotel_name, stay_date)
);
```
`currency` on `hotel_prices` is GBP, not EUR — `scan_hotels()` always sets it explicitly per row
(the vendored scraper's `BASE_CONFIG["country"] = "GB"` means Booking.com returns prices
pre-converted to GBP, formatted as e.g. `"£342"`; parsed by stripping everything but digits/`.`
before `float()` — a first real run crashed trying to `float("£342")` directly).

Both tables got an `updated_at timestamptz default now()` column added later, for the
Plan-next-trip UI's per-card "Last updated: 2 days ago" label:

```sql
alter table flight_prices add column if not exists updated_at timestamptz default now();
alter table hotel_prices add column if not exists updated_at timestamptz default now();
```

The `default now()` only fires on INSERT, not on an upsert that merges into an existing row
(same gotcha as `trips.updated_at` elsewhere) — `upsert_supabase()` in `scan_trips.py` stamps
`updated_at` explicitly onto every row it sends, generically, for exactly this reason, so a
refreshed price's timestamp is always current rather than stuck at whenever that row was first
inserted. A row with no `updated_at` at all (older data from before the column existed) shows
"Last updated: unknown" client-side rather than a wrong-looking relative time.

Both tables need `enable row level security` + an `allow all` policy, same as `trips` — a first
live run caught that the policy hadn't actually taken even though the tables had been created;
inserts failed with `42501` until the `create policy` statements were re-run explicitly. Both
tables exist on the live database now, with working policies. If a future session finds them
missing again (or a new environment/fork), `loadFlightPrices`/`loadHotelPrices` fail closed
(empty arrays, logged) and the Plan-next-trip screen just shows its empty state rather than
erroring — that's the fallback to expect, not a bug to chase.

The workflow needs **four** repository secrets: the already-added `SCRAPFLY_KEY`, plus
`DUFFEL_KEY`, `SUPABASE_URL`, and `SUPABASE_ANON_KEY` (the latter two only live in browser
localStorage today — the Action needs its own copies to write results; safe to expose per the
Tokens section above, this is just about the Action actually having them).

#### "Update now" button + live progress (`scan_progress` table)

The Plan-next-trip screen has an "Update now" button (top of the view) for triggering a scan
on demand instead of waiting for Thursday. Clicking it always shows a confirm modal first ("Are
you sure? (This costs credits and money)") — nothing fires on a bare click. On "Yes", the
client POSTs straight to `POST /repos/td169/kickbros-product-search/actions/workflows/scan-trips.yml/dispatches`
(`{ "ref": "main", "inputs": { "dates": ... } }`; the modal spells out which days will be
scanned) using the GitHub PAT from Settings
(`kickbros_github_token`) — GitHub's REST API sends CORS headers on all public endpoints, so
this works directly from the browser, no server-side relay needed, same as every other
third-party call in this app. Missing token → the button shows an inline message pointing at
Settings instead of silently failing.

The progress bar's percentage is **real**, not a timer — `scan_trips.py` writes it to a
single-row Supabase table, `scan_progress` (`id` fixed at `1`), which the client polls every
~3s while a scan is running:

```sql
create table scan_progress (
  id int primary key default 1,
  status text not null default 'idle' check (status in ('idle', 'running', 'done', 'failed')),
  percent int not null default 0,
  message text,
  started_at timestamptz,
  updated_at timestamptz default now()
);
insert into scan_progress (id, status, percent) values (1, 'idle', 0);
alter table scan_progress enable row level security;
create policy "allow all" on scan_progress for all using (true) with check (true);
```

`set_progress()` in `scan_trips.py` sets `running`/`0` right before the real work starts (only
for a real run — `--dry-run` and `--debug-offer` never touch this table), then updates
`percent` as it goes: flights and hotels are each a share of the total (0–50% / 50–100% when
both run; whichever phase is skipped takes the other's whole 0–100% share), advanced once per
search/scrape completed. The scan body is wrapped in `try`/`finally` specifically so a crash
still ends in `status: 'failed'` with the exception message — never stuck on `running` forever,
which would otherwise leave the app's progress bar spinning indefinitely with no way to tell
the difference between "still working" and "died silently."

**`scan_progress` keeps the previous run's final status until the next run's script actually
starts, about a minute after the dispatch** (the runner has to boot and install dependencies
first). The client used to poll straight after dispatching, so it read last week's `done` on the
first poll: the bar flashed "Updated" and vanished within a second and the button re-enabled,
while the real scan carried on unseen and its results never got loaded — this looked exactly like
"Update now does nothing", while inviting a second paid click. So `startScanUpdate` reads the row
*before* dispatching and remembers its `started_at` (`awaitingScanStart`), and `pollScanProgress`
treats anything with that same `started_at` as still belonging to the old run. It compares the row
to itself rather than to `Date.now()`, so a wrong device clock can't break it. Related rules, all
in the same code:
- If that first read fails, nothing is dispatched: without a baseline the scan couldn't be followed.
- A run that hasn't started within 5 minutes (`SCAN_START_TIMEOUT_MS`) ends with a message telling
  the user to check the Actions tab before retrying, rather than spinning forever.
- `running` only counts if `updated_at` is under 10 minutes old (`isScanAlive`): a run killed from
  outside (e.g. cancelled in the Actions tab) never reaches the script's `finally`, and would
  otherwise lock the button for good.
- A poll discards its result if polling stopped while its read was in flight, or a late read of
  the old `done` would bring the false "Updated" straight back.

Client-side, `scan_progress` is also how `openPlanTrip()` detects a scan already running when
the screen opens (from another device, or a manual `workflow_dispatch` from the Actions tab) —
deliberately read from this table rather than the GitHub Actions run-status API, since it's the
script's own live status rather than a snapshot of whichever run happened to be dispatched
most recently. While a scan is running, the existing flight/hotel options on screen are left
exactly alone (no clearing, no greying out, filters keep working) — `renderPlanTripResults()`
is simply never called by the poll itself, only by a filter change or by the final "done"
transition, which re-fetches fresh data and re-renders once, not before. On `failed`, the old
options are likewise left untouched; only an inline red error message shows.

Origins are a **fixed set** (Southend/Luton/Stansted) — never add Gatwick/Heathrow/City as
options. Destinations default to CDG+Orly; Beauvais is always scanned server-side too (so the
data exists) but defaults off client-side via a checkbox, with a coach-transfer-time note, since
its ~1h15 transfer eats into the 11:00 arrival margin.

`scripts/vendor/bookingcom.py` is **vendored, not original code** — from
`github.com/scrapfly/scrapfly-scrapers` (NPOSL-3.0), kept byte-identical below its attribution
header except `BASE_CONFIG["country"]` changed from `"US"` to `"GB"`. See the header comment for
why vendoring is fine here (personal tool, not redistributed) despite the non-profit-flavored
license. The pinned hotel list inside `scripts/scan_trips.py` needs real, verified Booking.com
URLs for hotels actually on Rue Saint-Honoré between Concorde and the Louvre — check that list
first if hotel results look wrong or the scan comes back empty.

Arrival/departure time cutoffs (11:00 / 21:00–23:59) are **fixed constants** in
`scripts/scan_trips.py`, not a live control in the browser — filtering happens during the
scheduled scan, so a client-side time picker wouldn't change anything already computed. A
manually-triggered `workflow_dispatch` run can override them without any UI for it.

The client (`openPlanTrip`/`renderPlanTripResults` in `index.html`) is a pure read + rank +
"Use this trip" screen: filters `flight_prices` by picked days (`isDayInScope`; nothing picked
means every upcoming Mon–Thu, not nothing) and the origin/destination checkboxes, joins each
candidate to the cheapest `hotel_prices` row for that date within the tier filter, sorts by total
ascending after fitting trips (Luton first on ties), and "Use this trip" pre-fills the existing
New Trip modal (`openNewTripModal(prefill)`) rather than creating anything without review. Picked
days live in `localStorage` (`kickbros_plan_trip_days`, per device, pruned of past days). A picked
day with no flight row at all is named in `#planTripMissingDays`; this checks the whole flight
cache, not the checkbox-filtered list, so unticking an airport can't wrongly suggest a paid rescan.
The top-15 cut only applies with nothing picked, so every picked day with a price always shows.
