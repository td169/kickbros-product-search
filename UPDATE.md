# UPDATE.md

A running log of what's changed in the app, in plain language. Newest entry at the top. This
is for tracking progress at a glance — for the technical "how it works" reference, see
[CLAUDE.md](CLAUDE.md).

---

## 2026-12-22 — Content: daily footballer-fit posts

- **New "Content" tile on Home**, next to Marketplace. Each day it offers **3 pitches** (a
  footballer's fit, from three different players where possible). Pick one; the other two stay for
  later days. You can also skip a day, pin a pitch to a date, or browse the whole pool (and the
  archive: pitches nobody picked for 4 weeks).
- **On pick, the Hub prices every item with its normal check.** Each item becomes a catalog product
  (or is matched to one you already have). Our price is the Hub's sale price; the comparison is UK
  retail, or the **market price** for Chanel, Goyard and Hermès (that list is in Settings → Pricing).
  "Market price: to confirm" stops the download until it's filled in. A market price you type is
  saved to the catalog; our price you type is saved to that post only.
- **The slides**, 1080×1350, dark and light, matching the Matchday Issue: cover, one slide per item
  (photo, circle zoom on a detail, number, name, the fact, price breakdown, "We can also get" with
  2–3 same-brand products), or up to 3 items of one brand on a shared slide (like the blueprint's
  Dior page), then "Sourced & similar" from **Our photos** (your own photos, uploaded from the
  Content screen). No links anywhere; "Prices subject to change" and
  the photo credit (Instagram or TikTok icon + handle) on every slide.
- **Everything is editable** before download (names, facts, cover lines, prices, photo crop, where
  the zoom circle sits (tap the preview), order, leave an item off). **Download** gives a zip of
  `01-cover.jpg`, `02-…`; on a phone, **Share** sends them straight to Photos/Instagram. The caption
  (with credits) is ready to copy. **Mark as posted** when it's up.
- **The Backlog sheet** stays in step: the Hub is the master copy and rewrites the sheet's tabs
  after each scout run, pick and post. Players and Sources you still edit in the sheet.
- **The weekly scout** (Wednesdays 10:35, a Claude Code cloud task, so the Mac can be off) tops the
  pool up to 21 pitches. It doesn't run yet: see the setup steps below, then one test run of 3
  pitches before it's scheduled.
- **One-time setup** (full steps in CLAUDE.md, "Content"): run `migration/content.sql` in Supabase;
  make a Google service account and share the Backlog sheet with it as Editor (and stop sharing the
  sheet with "anyone with the link"); add its key and the sheet's ID as Supabase function secrets and
  deploy `content-sheets`; then the first import.

## 2026-12-18 — WTB "To quote": you as the middleman

- **To quote no longer looks anything up on brand websites.** Each card is something a buyer wants
  that someone in your groups is selling: who's selling it and for how much, your quote (their price
  plus your usual markup: over £3,000 +5%, £1,000–£3,000 +10%, under £1,000 +£60) and your profit.
- Open one to see every seller (cheapest first), tap **Use** to buy from a different one, type the
  price a seller told you or your own quote, then **Copy reply**, **Message buyer** or
  **Message seller**. Statuses and **Won → Add as a client request** work as before (the request now
  says who you're buying from and at what price).
- Wants nobody is selling are under "Nobody selling yet".
- **Fixed:** a WTB with a budget on the same line ("WTB Lady Dior medium black, budget £5,500") never
  matched any seller. It does now, in Sellers in groups too.
- **One-time:** run `migration/marketplace_wtb.sql` again in Supabase (it adds 4 columns), so the
  seller you pick and a price you type are remembered. Until then the app says so; statuses still save.

## 2026-12-18 — Trips: store finder map removed

- The map of Paris stores (and its store list and "Locate me") is gone from the bottom of every
  trip's page, since it wasn't used. Trip pages now end with the products. Nothing else changed.

## 2026-12-18 — Fix: trip SQL failed with "relation clients does not exist"

- Running `migration/trip_items.sql` stopped at the first line because the trip tables pointed at
  the **clients** table, and the Clients tab's tables had never been created in Supabase. Nothing
  was changed by that failed run.
- `trip_items.sql` and `trip_missed_orders.sql` now work **without** the Clients tables. Run
  `trip_items.sql` again, a step at a time as before.
- New **`migration/clients.sql`** sets the Clients tables up (clients, their requests, linking a
  client to a product). Safe to run whole and to run again. Until it's run, the Clients tab now
  shows that SQL with a Copy button, instead of just saying "No clients yet".

## 2026-12-18 — Lookbooks (Clients tab)

- **New "Lookbooks" section at the top of the Clients tab.** Make a PDF of products and your
  prices to send to clients who aren't sure what they want, instead of messaging them one by one.
  No client needs to be picked.
- Every page is white with the KickBros logo (with its text) in black, centred at the top. The PDF
  has a cover (your title, "LOOKBOOK", an optional line under it), then one product per page: the
  photo, brand, name and **our price**. Nothing about savings, RRP or profit.
- Add products **from your catalog** (tick several, add them at once; the price is the sale price
  in the catalog, or the suggested one if it has none), or a **custom product**: type its name,
  brand and price and add a photo (choose one, or paste an image link). Leave the price blank for
  "Price on request".
- Optional **section pages** ("Bags", "Shoes") with just a title, an optional line at the bottom of
  every page ("Message us on WhatsApp to order"), and the prices in £, €, $ or AED (converted at
  today's rate, whole numbers; no rate, no PDF).
- Reorder with the arrows, tap a page to change it. Changes stay in the lookbook: the catalog is
  never touched.
- **Make the PDF** shows a preview of every page, then **Share PDF** (on the phone: straight to
  WhatsApp) or **Download PDF**. Lookbooks save as you go, so you can reuse or update one later.
- **One-time setup:** run `migration/lookbooks.sql` in Supabase's SQL editor. Until then lookbooks
  are kept on the device that made them, and move in by themselves once the table exists.

## 2026-12-18 — Marketplace: WTB "To quote"

- **WTB now opens on "To quote"**: what people in your groups want, for brands you can buy in
  Paris, with the price you'd quote. The old WTB list (who in the groups is selling it) is still
  there under "Sellers in groups".
- Each item is priced automatically as you scroll to it: your catalog first (free), otherwise the
  brand's own site through Google, then your normal pricing (détaxe, margin, the savings cap). The
  card shows "Quote £1,457 · profit £118", and whether that's within the buyer's budget.
- **"Check this"** says when to look before quoting: a colour or size the buyer asked for, a
  slightly different item found, no French price, or not found at all.
- Open an item for: the prices (change them and the quote follows), a ready reply ("Can get this
  for £1,457, brand new from the store, ready in ~2 weeks", editable, and you can make your own
  wording the default), **Copy reply**, **Message** (WhatsApp with the reply), **Savings card**,
  and the status: New, Quoted, Won, Lost, Ignore. **Won** can add the buyer as a client with a
  request for the item, in one tap.
- Watches, brands you can't buy in Paris and posts that don't name an item are under "Other WTB",
  folded away.
- "Price them all now" prices every item at once (it asks first: each one costs a few Serper
  searches). Nothing is looked up twice.
- Only as fresh as your last chat import; live alerts would need a separate WhatsApp bot.
- **One-time setup:** run `migration/marketplace_wtb.sql` in Supabase's SQL editor. Until then,
  items already in your catalog are still priced, but nothing is searched or saved.

## 2026-12-17 — Marketplace: Discounts

- **New "Discounts" section in the Marketplace**, next to WTS and WTB. It picks out the posts where
  someone's offering a discount: staff, VIP and friends-and-family discounts, codes, vouchers and
  gift cards, cashback, tax-free shopping, "20% off at Printemps".
- Each card shows the discount ("20% off", "Up to 40% off"), the store, which brands ("All brands",
  or named ones, less any excluded), in store or online, the city, conditions (minimum spend,
  excluded brands, full price only, the offerer's fee), when it ends, who's offering it and in how
  many groups. The same offer posted by several people or in several groups shows once. Expired
  ones go to the bottom, greyed out.
- Filter by store, brand, in store / online, minimum %, location; sort by newest, biggest discount
  or most groups. "Message" opens WhatsApp to the person offering it.
- **"What would it cost?"** on each discount: paste a link or pick a catalog item, and it shows the
  price after the discount (and fee) next to the normal FR détaxe cost, and your profit at your
  normal sale price.
- These posts no longer show among the WTS listings. Nothing to set up: it works on what's
  already imported, and is only as fresh as your last chat import.

## 2026-12-17 — Perfect conditions on each trip

- **New "Perfect conditions" button on every trip**, under "Edit trip details". It shows what the
  trip made against what it could have made: "Made £400 · could have made £1,850 · gap £1,450",
  the biggest reason in one line ("£1,100 lost to out of stock, all Goyard"), then the gap by
  reason and by brand, the missed orders, and the orders that actually happened.
- **Add a missed order** from a link, the catalog, or by typing it: brand, client, quantity, reason
  (out of stock, price too high, client dropped out, couldn't find it, détaxe refused, ran out of
  time, budget / cash limit, other + a note). The expected sale price and profit are worked out the
  normal way from the FR/UK prices (same détaxe, margin and savings caps as the Prices card), and
  you can type over them. For a link that isn't in the catalog, "find them on Google" looks the
  prices up (uses Serper credits) without adding anything to the catalog.
- Missed orders are kept apart: they never show in the catalog, stock, or the trip's real totals.
- **One-time setup:** run `migration/trip_missed_orders.sql` in Supabase's SQL editor. Until then
  the sheet shows the SQL with a Copy button.

## 2026-12-17 — Trips keep their own copy of each item, and nightly backups

- **Why items vanished from old trips:** the app only ever loaded your newest 300 products, so once
  the catalog grew past that, the oldest trips' items stopped showing. They weren't deleted. It now
  loads everything.
- **Why trip prices changed:** a product and "the one trip it's on" were the same record. Checking
  the same bag again for a new trip moved it to the new trip and wrote the new prices (and a fresh
  suggested sale price) over the old trip's. Just opening a product also re-saved its profit at
  today's exchange rate.
- **Now each trip has its own copy of each item** (prices, sale price, quantity, status, client,
  notes). Edit an item on one trip and nothing else changes: not the catalog, not other trips. The
  same product can be on several trips. A re-check only updates the catalog. Opening a product
  changes nothing until you edit it.
- **Remove from trip** now asks first, and only takes it off that trip.
- **One-time setup:** run `migration/trip_items.sql` in Supabase, step by step (step 2 is a dry run
  that shows every trip's totals before and after). Until then trips show the old way and can't be
  added to; the trip page has a Copy button for the SQL.
- **Checking old trips against the Excel file:** `migration/compare_trips.py` lists what's missing
  or different, per trip, and restores only the numbers you pick.
- **Backups:** every night all tables go to a private "backups" folder in your Supabase (last 30
  days kept), and Settings → Backups downloads everything now, as JSON or Excel. Your Supabase plan
  (Free) has no backups of its own, so these are the only ones.

---

## 2026-12-12 — Marketplace: Google photos saved to your own storage

- **Each photo found on Google is now copied into your Supabase storage** as soon as it's found,
  and the card uses that copy, so it doesn't disappear if Google removes its copy. Every saved
  photo is reused for every listing of the same watch reference or item name, as before.
- Photos found before this are copied by themselves a few seconds after the Marketplace opens.
- About 20KB each (~55MB for every card), in the same storage the chat photos use. "Delete all
  marketplace data" removes them too.

---

## 2026-12-12 — Marketplace: WTS and WTB sections, to middleman

- **The Marketplace now has WTS / WTB / Groups** at the top. WTS is what was there (Fashion and
  Watches underneath).
- **WTB lists what people in your groups want to buy, with who's selling it.** Each WTB post is
  matched to the WTS listings by what it names, the size, and for watches the reference and dial
  colour. A card shows "3 selling · from £470" (in their size), plus "£X under it" when the buyer
  gave a budget. Open it for every seller, cheapest first, each with Message; and Message buyer.
  It opens on the ones someone's selling for (107 right now, of 1,189 WTB posts); Filters → Show
  lists the rest.
- **The other way round**: a listing someone wants says **Wanted** on its card, and "Someone wants
  this" inside, with the buyer and a Message button.
- Matching is by the words in the post, so check the item, size and condition with the seller
  before promising it. Vague posts ("WTB uk10", usually a photo the export didn't keep) can't be
  matched.
- A post starting "WANT TO BUY" was being read as a sale; new imports now read it as a WTB.

---

## 2026-12-12 — Marketplace: price on the photo, bigger logo, no names on the cards

- **"Add the price"** when downloading a listing's photos: an Instagram-style "£x" goes on each
  photo, with **x = the seller's price + your markup**: over £3,000 +5%, £1,000 to £3,000 +10%,
  under £1,000 +£60, rounded to the pound. Prices in HK$/US$/€ are turned into £ first. The tick
  shows the figure and how it was worked out before you download.
- **The logo is bigger**: about a third of the photo across (it was a fifth).
- **Cards no longer show seller names**, just "2 sellers" when there's more than one. Names are
  inside the listing.

---

## 2026-12-12 — Marketplace: photos from Google for listings without one

- **Cards with no photo get one from Google Images**, found by the item's name: one search per
  watch reference ("Rolex 126610LN", shared by every listing of it) and one per fashion item. A
  watch picture is only used if it's labelled with that reference. Saved, so nothing is searched
  twice, on any device.
- They fill in as you scroll. **"Find them all on Google"** (under the stats) does every card at
  once: it asks first (about 2,700 searches, 1 Serper credit each, roughly an hour, one at a time),
  shows progress, can be stopped, and carries on from where it was.
- Always marked **"Google image"**, and in a listing "Photo from Google, not the seller's". No logo
  download for these.
- Every Serper search in the app now waits its turn, so finding photos never overlaps a price check.
- The `marketplace_images` table is set up in Supabase (done 2026-12-12), so it's ready to use.

---

## 2026-12-12 — Marketplace: HK dollar prices, group chats by name, photos with the logo

- **Prices read properly.** "11k" is 11,000 however it's written ("hkd581kk", "usdt~545k",
  "💲385kN2", "HK399k", "hkdd320k", "HKaD469K", "KD395K"). Before, these came out as HK$581 or 10
  USDT, or had no price at all.
- **"$" from Hong Kong dealers is HK dollars**, not US dollars. A $92,000 Datejust is about £9,000,
  not £72,000. A post or chat that's clearly Hong Kong reads "$" as HK$, unless that line says
  USD/USDT. The £ shown next to each price uses the right currency. Watch listings priced in US$
  went from 2,799 to 54.
- **Listings with no brand are hidden** (gift cards, "WTS size 42 £965", trading-signal spam).
  Filters → "Show listings with no brand" brings them back.
- **Groups section** (was Links): every WhatsApp group invite posted in the chats, **titled with
  the group's real name** from WhatsApp (rather than whatever the message said, like "Click to join now"),
  with an **Open in WhatsApp** button. Each group shows once, however many chats it was spammed to.
  Invites that no longer work are left out. Posts with an invite never show as listings now.
- **Download with logo** on every listing with photos: all its photos with the KICK BROS logo,
  top centre or bottom left (your choice is remembered). The logo is white, or black / blue / grey
  where white wouldn't show on that photo. On a phone it opens the share sheet (Save Images).
- The live data was re-read with these rules (`--reprocess` in the laptop script).
- **To do, once (optional):** update the `lens-proxy-ts` function in Supabase with the new
  `supabase/functions/lens-proxy/index.ts` (v3, Settings → "copy its code"). It's only needed so
  invites from chats imported **in the app** get their names. The laptop script names them anyway.

## 2026-12-12 — Marketplace: the WhatsApp groups as one list

- A new **Marketplace** tile on Home. It turns exported WhatsApp WTB/WTS group chats into listings:
  brand, item, price, size, condition, seller, which groups, and when.
- **The same item posted again and again shows once**: "Posted in 7 groups · 23 times", with the
  first and latest date. The same photo from different sellers is one listing with every seller,
  cheapest first.
- **Watches have their own section**, one card per reference (e.g. 126610LN) with every seller's
  price inside, plus model, year and full set / box & papers / watch only. Prices in HK$, $ or €
  also show roughly in £. Anything in the wrong section can be moved, and stays moved.
- **Filters**: brand, price, group, seller, size (fashion), model, set, year (watches), date
  (7/30 days), search, and sort by newest, price or most reposted. Requests (WTB) and chat stay
  hidden unless "Show requests / chat" is ticked.
- **On a listing**: Check price (finds the item on the brand's own site and opens the normal price
  card, which now also shows the seller's price and your margin against it), Message seller
  (WhatsApp), Hide (stays hidden after later imports).
- **Links**: every WhatsApp group invite posted in the chats, newest first, with how often and
  where. **Top spammers**: who reposts most.
- **Loading the chats**: the big first load runs from the laptop
  (`scripts/import_whatsapp.mjs`, dry run first). "Import chats" in the app adds newer exports
  later, several files at once. Importing the same chat again never doubles anything.
- **Photos**: only for kept listings, at most 4 each, shrunk to 800px. The current export (86 chats)
  needs about 209 MB of the free plan's 1 GB.
- **Privacy**: the chats are other people's names, numbers and photos, so they're never in the
  code. They're only in Supabase, and **Settings → "Delete all marketplace data"** removes the lot.
- **Needs setting up once**: three tables and a photo bucket. The SQL is in CLAUDE.md under
  "Marketplace". Until then the screen says the tables are missing.

---

## 2026-12-10 — Set up a computer, not just a phone

- Settings → "Set up another device" now has two choices: **Phone (QR code)**, as before, and
  **Computer (link)**.
- Computer: AirDrop the link, or email or message it to yourself, then open it on the computer and
  type the 8-character code shown on your phone. The link is locked with that code, so it's safe
  to send. Just never send the code with it. Both stop working after 30 minutes.
- Opened from a phone, the sheet starts on Computer; from a computer, it starts on the QR code.
- Pasting a setup link into a tab that already has the app open now works (before, nothing
  happened).

---

## 2026-12-04 (later) — A product looks the same in the Catalog as on Prices

- Opening a product from the Catalog, a trip or a client now shows the same card as Prices:
  exchange rate, the détaxe stamp, "Your sale price", how far below the UK RRP it is (and the
  tier-cap badge), profit at sale price and at reseller price, total profit / spend, and
  "refresh rate".
- Market price (Suggest, eBay) moved to the bottom: scroll down past Status and the client to
  reach it.
- The eye button is in the product window too, and blurs the same figures.

---

## 2026-12-04 — eBay prices in Suggest, and any designer brand works

**eBay median in "Suggest"** (market price, in a product's details):
- Tapping Suggest now also searches **eBay UK** and shows the 6 listings closest to the item
  (photo, title, price, condition, a link to eBay), with **"eBay median: £1,640"** in big text.
- It's labelled **"eBay asking prices"**: what sellers ask, not what things sold for.
- Cleaned first: Buy It Now only, sellers in the UK, no sellers with zero feedback, nothing like
  "dust bag", "box only", "replica", "inspired", and no other sizes or models (a St Louis GM isn't
  counted for a PM, a Birkin 35 isn't counted for a 30). Fewer than 3 left: it says there aren't
  enough to be useful.
- Untick any listing that isn't the same item and the median changes. **"Use median"** puts it in
  Market price with "eBay median, 4 Dec" as the source. Nothing is filled in until you tap it.
- One eBay search per tap, remembered for 24 hours per product.
- **Needs setting up once** (steps in CLAUDE.md under "Savings card"): a free eBay developer
  account, its production keys added as two Supabase secrets, and the `ebay-search` function
  deployed. Until then it says "eBay keys not set up in Supabase" or that the function is missing.

**Any brand works now, not just the 12 built in:**
- Paste a link from Celine, Saint Laurent, Bottega Veneta, Fendi, Valentino, Miu Miu, Loewe,
  Givenchy, Balmain, Alaïa, Cartier, Van Cleef & Arpels or any other designer site, and you get the
  normal card instead of "Brand not recognised". The brand's name comes from its site, and new
  brands appear in the Catalog brand filter by themselves.
- The French page is found by swapping the country part of the link, and only used once the page
  itself shows it's the same product in France. Otherwise it's looked up on Google by the
  product code.
- When the brand's own sites don't give a price, the app looks at **department stores**:
  Printemps, Galeries Lafayette and Le Bon Marché for France, Harrods, Selfridges and Harvey
  Nichols for the UK. The card then says e.g. **"FR price (Printemps)"**.
- **Retailer links work too** (Net-a-Porter, Farfetch, Mytheresa, Selfridges, Harrods, SSENSE,
  Matches…): the app finds the brand's own page for that item and says **"Found from Net-a-Porter
  link"** on the card. The retailer's own price is never used.
- Brands whose sites block the scraper are remembered, so later checks go straight to Google.
  Needs one SQL paste for the `brand_profiles` table (in CLAUDE.md); it works without it, but
  only remembers on this phone.
- Checked against real pages: Valentino (£2,750 / €2,980), Van Cleef & Arpels (£8,550 / €10,100)
  and Alaïa (£1,200 / €1,300) found the right French page and both prices. Celine, Saint Laurent,
  Bottega Veneta, Givenchy, Cartier, Tiffany, Rolex, Fendi and Miu Miu blocked a plain browser
  here, so for those, prices will most likely come from Google.

**Fixed for every brand:** a price written on a page as "8550.0" was read as 85,500. It's read
as 8,550 now.

## 2026-12-01 — Prices on mobile data abroad (O2)

- In Paris on O2, every Google search failed: O2 blocks the address the app used. Searches now
  go round it through your Supabase project when that happens, and Settings has "Searching on
  mobile data" to test the connection. The app also finds the relay under the name it was created
  with (`lens-proxy-ts`).

## 2026-11-30 (later) — Image search reads the photo; Christian Louboutin added

- A screenshot of an LV jacket was priced as a different item, because Google Lens matched pages
  that only showed the jacket in a "you may also like" row. The app now reads the name and code
  in the photo and puts the page for that item first, marking the others "Name differs from photo".
- Christian Louboutin links (UK and France) now work.

## 2026-11-30 — Image search: says when the Lens relay is missing

- **"Couldn't reach the Lens relay on Supabase (Load failed)"** on the iPhone wasn't a connection
  problem: Supabase has no function called `lens-proxy` on the project (checked from here, it
  answers "Requested function was not found"). It needs deploying again under exactly that name.
- **The app now says so** instead of "check your connection": "Your Supabase project has no Edge
  Function called "lens-proxy"…". When that happens it still tries Google Lens directly, so image
  search works if that call gets through. A "Verify JWT" problem is now named on the phone too.
  Before, Safari hid both behind "Load failed", and my tests couldn't show it because the test
  browser quietly let those calls through.

## 2026-11-29 (night) — Store map: gold pins, a store list, tap to find

- **Gold rings** round every logo on the map.
- **A list of the stores under the map**: logo, store name and street. It follows the brand
  buttons, so tapping Louis Vuitton or Goyard shows only those stores on the map and in the list.
- **Tap a store in the list** and the map moves to it and its pin turns into a pointed gold
  location pin, so you can see exactly which one it is. Tap that pin for the address and
  Directions; tap empty map to go back to normal.

## 2026-11-29 (evening) — Store map: black and white, brand logos, follows you

- **The map is black now, with white lines**, like the rest of the app. It shows streets, street
  names, the outlines of buildings, the Seine and a short list of landmarks (Place Vendôme,
  Concorde, Tuileries, the Louvre, Opéra, Madeleine, Galeries Lafayette, Arc de Triomphe, Eiffel
  Tower and a few more), and nothing else: no shops, restaurants or metro signs.
- **Each store pin is the brand's logo** (LV, Dior, Chanel, the Hermès H, Goyard, Gucci's GG, the
  Prada triangle, Loro Piana's crest, the Moncler patch, Balenciaga's B, the Burberry knight)
  instead of "Goy", "Bal" and so on. A tapped pin turns white.
- **It opens zoomed in on Rue Saint-Honoré**, from Hermès on the Faubourg to Place Vendôme. Rue
  Saint-Honoré and the Faubourg are drawn a bit brighter and always named. Tap "All" to come back
  to this view, or a brand to see all of its stores.
- **It follows you.** Tap "Locate me" once and allow location: the blue dot then moves with you
  as you walk, and the button turns blue. After that, opening a trip shows where you are straight
  away, without tapping. It stops when you leave the trip page or put the phone away, to save
  battery.
- On a store that's next door to another one (the Faubourg has five in 100 metres), pins overlap
  until you zoom in.

## 2026-11-29 (later) — Every brand tested with real links: wrong prices stopped

I pasted a real UK link and a real French link for all 11 brands, with the phone set to French
and then to UK, and fixed what went wrong. The big finding: **the app sometimes showed a real
but wrong price**, always one it got from Google Shopping. A blank box is now shown instead.

- **No more prices for the wrong product.** Shopping was trusted whenever the seller was the
  brand. That gave a £34 Dior lipstick as the price of a Lady Dior bag, a different Dior bag's
  €4,700, £3,980 for a £640 Hermès sandal, and for a Gucci bag one of three Gucci listings
  (£2,070 / £2,210 / £2,300) picked at random. Now a Shopping listing only counts if its title
  is this product, and if the brand's listings disagree on the price, no price is shown.
- **"via Google, check"** now appears next to a price that came from Google instead of the
  brand's own page. Google can be out of date: it still had £2,050 for a Prada bag that costs
  £2,900. Open the listing and check before quoting a price with that label.
- **Prada now gets its real prices.** It was marked "can't scrape" without ever having been
  tried for real. It works: £2,900 / €3,200, straight from Prada's pages.
- **Hermès** now finds the other country's link by its product code, so both pages get checked
  (£640 / €635 for the Oran sandal, from either link).
- **Loro Piana** now finds both links and its prices (£800 / €890 for a Summer Walk), by
  searching the exact colour code.
- **Scrapes are steadier:** a failed page gets another go (Balenciaga failed one side at random
  before), slow pages get more time (Moncler now gets both prices), and French prices written
  "1 390,00 €" are recognised while the page loads.
- **Goyard** no longer scrapes: its pages never gave a price and a check could take 3 minutes.
  You get both links at once; type the prices in.
- **"link not found"** no longer says "(price found anyway)" when no price was found.
- **Still no prices online (type them in):** Dior and Chanel (Google doesn't show them), Goyard.
  Dior, Louis Vuitton, Chanel and Loro Piana block scraping entirely.
- **Gucci started blocking the scraper** late in the day. Its prices still come through Google
  when Google is sure; if this carries on it'll move to the "type it in" group.

**Live results** (one real product per brand; UK link and FR link each pasted with the phone in
French and in UK settings; the phone setting made no difference anywhere). Both links were found
in every one of the 44 checks. "Google" = shown with "via Google, check".

| Brand | Item | UK price | FR price | Where the prices come from |
|---|---|---|---|---|
| Burberry | Kensington trench | £1,895 | €2,150 | Brand page, every time |
| Balenciaga | Le Cagole XS | £1,890 | €1,990 | Brand page, every time |
| Prada | Small leather bag | £2,900 | €3,200 | Brand page (Google still had an old £2,050) |
| Moncler | Bady jacket | £1,340 | €1,390 | Brand page; UK missed once in 4 |
| Louis Vuitton | All In GM | £2,120 | €2,300 | Google (LV blocks scraping) |
| Hermès | Oran sandal | £640 | €635 | Brand page or Google; UK missed once in 4 |
| Loro Piana | Summer Walk loafer | £800 | €890 | Google; UK often missing |
| Gucci | GG Marmont medium | blank | €2,300 | Google; UK blank (three different Gucci prices on Google) |
| Dior | Lady Dior medium | blank | blank | Blocked, and Google shows no price |
| Chanel | Ballet flats | blank | blank | Blocked, and Google shows no price |
| Goyard | Saint-Sulpice card holder | blank | blank | No price online for the scraper or Google |

---

## 2026-11-29 — Real-link test, part 1: Gucci and Goyard links fixed, faster scrapes

- **Gucci:** pasting a French Gucci link never found the UK page. Gucci changed its French links
  to `gucci.com/fr/fr/…` (they used to be `/fr/fr_fr/`), so the app didn't recognise them. It now
  handles both, and builds the French link in the new shape. Tested live: £2,210 / €2,300 for a GG
  Marmont, from either link.
- **Goyard:** the "FR listing" link pointed at a French store that doesn't exist (`fr_fr`), which
  just redirected you to whatever store your location picked. France is Goyard's European store,
  `eu_fr`, and the link now goes there.
- **Correction to yesterday:** the scraper can't visit UK links from the UK and French links from
  France on your Apify plan. The free plan's connections are all in the US, so every one of those
  attempts failed and was retried, wasting about 20 seconds per side. It now goes straight to the
  US connection, which gave the right £ and € prices in testing. That also means the scraper's
  country wasn't what caused the trouble in Paris. Apify's residential connections can do the UK
  and France, but they're paid per use, so that's your call.

---

## 2026-11-28 (evening) — Prices work the same abroad, and on a bad connection

- **Being in France changes nothing now.** I checked everything the app sends: none of it depends
  on your phone's language, time zone or location. The one real gap was the scraper (Apify): it
  used a random country's connection, and brand sites redirect by country, so it could land on the
  US site with no £ or € price. It now always visits UK links from the UK and French links from
  France.
- **Slow 4G or roaming:** every Google lookup now gives up after 20 seconds and tries once more by
  itself. If it still can't get through, the card says "Couldn't reach Google for the FR price. Tap
  to retry." instead of just leaving the box empty.
- **Phone with no keys:** the card now says what's missing ("Add your Serper key in Settings",
  "Not saved to the catalog"…) instead of showing blank boxes. Without the Apify key it still gets
  the prices from Google. Without Supabase it still looks the prices up; it just can't save them.
- **Settings → Set up another device** makes a QR code and link that copies all your keys onto
  your phone. Scan it with the phone's camera, it opens the app and fills Settings. The link has
  your keys in it, so only open it on your own devices. It stops working after 30 minutes.

---

## 2026-11-28 (later still) — Search by image finds UK stores first

- **UK links come first.** The photo search now asks Google Lens for UK results explicitly, so it
  doesn't matter where your phone is. When it finds the item on several brand pages, the UK page is
  listed first, then the French one, then any other country.
- **No more US links.** If the only brand page it finds is for another country (say the US Louis
  Vuitton site), it turns it into the UK page and marks it "UK version". For Hermès and Loro Piana,
  whose links can't be converted, it looks up the UK page with one extra search.
- **The "Load failed" fix.** The photo search now goes through a small relay on your own Supabase
  (called `lens-proxy`). It needs deploying once: the steps are in CLAUDE.md under "Search by
  image" (copy one file into the Supabase dashboard). Until then the app tries the old direct way,
  and if that fails it tells you the relay isn't set up yet.
- As before, nothing is priced until you tap the right product.

---

## 2026-11-28 (later) — Store finder map on every trip

- At the bottom of a trip's page there's now a **Store finder**: a map of Paris with the main
  stores of every brand the app supports (Louis Vuitton, Dior, Chanel, Hermès, Goyard, Gucci,
  Prada, Loro Piana, Moncler, Balenciaga, Burberry). 24 stores in all.
- Tap a brand along the top to show only its stores, or "All". Tap a pin for the store's name,
  address and a **Directions** button (Apple Maps on your iPhone, Google Maps on a computer).
- **Locate me** puts a blue dot where you are. It only asks for your location when you tap it.
- **Your hotel** shows as a gold pin when the trip was made from Plan next trip with a hotel. Some
  Booking.com flats can't be found on the map by name; it tells you when that happens.
- One finger moves the map and two fingers zoom it, without the page moving.

Some store addresses only came from press and guide listings, not the brand's own website. They're
listed in CLAUDE.md (Store finder) so you can check them. The hotel pin needs a one-off SQL line
(also there); without it everything else on the map still works.

---

## 2026-11-28 — Savings card: market price and other currencies

- **Market price for rare stock.** A product now has a "Market price (rare stock)" box, below the
  prices, in its popup. Put in what a reseller would charge (Chanel classic flaps, Birkins, Goyard
  and so on), plus where you saw it. It's only for the client's card: your pricing, the savings
  cap and profit still use the UK and FR prices, exactly as before.
- **Suggest** next to it does one Google Shopping search for the item and lists what resellers
  are asking. Tap one to use its price. It never fills the box on its own, because condition
  changes the price.
- **Before each card you pick two things:** compare against UK RRP or Market price (market is
  picked for you when there is one), and the currency: £, €, AED or $. It remembers your last
  currency on that phone.
- Every figure is converted at today's rate and shown in whole units. AED is worked out from the
  dollar (the dirham is fixed at 3.6725 to the dollar). If the rate can't be fetched, it says so
  and doesn't make a card.
- The card never shows VAT, détaxe, or which reseller a market price came from.

**Needs a one-off SQL in Supabase** (in CLAUDE.md, under "Savings card"). Until then the market
price box says it can't save, and everything else works as before.

---

## 2026-11-15 (later) — Search by image: buttons you couldn't scroll to

- **The bottom of the Prices screen was stuck behind the link bar.** The link bar floats over the
  bottom of the page, and the page didn't leave room for it, so the image search's buttons could
  end up underneath with no way to scroll them up. The page now leaves that room.
- **Swiping on the photo now scrolls the page.** The photo fills most of a phone screen and used
  to swallow every swipe. Now an up/down swipe on it scrolls, and only the four corners (made
  bigger) hold your finger to resize the box. A sideways drag still moves the box.
- **"Adjust crop" and "New photo" no longer show up early.** They were appearing under the photo
  before any search had finished, next to "Change photo" and "Search", which do the same jobs.

## 2026-11-15 — Search by image

On the Prices screen, under "Prefer to paste both links yourself?", there's a new **Search by
image** card. Give it a photo (a client's WhatsApp screenshot, an Instagram post) and it looks for
that product on the brand's own website, then runs the normal price check on the link you pick.

- **Adding the photo:** tap the card (on a phone it offers the camera or your photos), drag a file
  onto it, or just paste a screenshot with Cmd/Ctrl+V while on Prices.
- **Crop first:** drag the corners of the box so it holds only the item, then tap **Search**.
- **You always confirm.** It shows up to 5 products from brand sites, each marked "Official site",
  and "Best match" when there's exactly one. Tap the right one and the usual check runs. Nothing is
  priced until you tap.
- **If it isn't on a brand site** it searches that brand's site by the item's name. If that finds
  nothing either, it says so and shows the other matches (resellers and so on) as links to open.
- **Your photo is deleted** from storage as soon as the Google search is done, whether it worked
  or not. If the delete ever fails, it tells you which file to remove.
- **Cost:** each search uses Serper credits. I couldn't confirm the number from Serper's site, so
  the card shows what each search actually used.

**Needs a one-off setup in Supabase** before it works: a storage bucket called `lookup-images`.
The SQL is in CLAUDE.md under "Search by image". Until then the card tells you it's missing.

This was tested with made-up search results only, not against the real Google Lens service.

---

## 2026-11-14 (later) — Savings card: KickBros price in whole pounds

The KickBros price on the card is now always whole pounds (e.g. £810, never £810.50 or £809.99).
It's the price you charged rounded to the nearest pound, and "Saved" is worked out from that shown
price so the numbers on the card add up. The price saved on the product itself doesn't change.

---

## 2026-11-14 — Savings card to send to clients

Every product in the Catalog (and in a trip, and in a client's purchases) now has a small download
button on the right. Tap it and the app builds a phone-size picture (1080 x 1920 JPG) showing the
product photo, its name, the UK RRP crossed out, the KickBros price, and "Saved £…" in big green
with the percentage off. The background takes its colour from the product photo, with the KB logo
as a faint pattern, and the logo sits at the bottom of the card.

- **The price charged** is the sale price already saved on the product. If there isn't one, it
  asks "What did you charge?" once (filled in with the app's suggested price) and remembers it.
- **No saving, no card.** If the price charged isn't below the UK RRP, or there's no UK price, it
  tells you instead of making a card.
- **On your phone**, Download JPG opens the share sheet, so you can tap Save Image and it goes to
  Photos. On a computer it downloads the file.
- If a product's photo can't be loaded, the card still gets made with a KB placeholder and a note
  tells you.

---

## 2026-11-12 — FR price: search the way you do, and a log to see what Google sent

The Chanel 11.12 bag still came back blank even though googling its link shows "14 000 €" as the
very first result. The app's price reading handles that text fine, so the difference is the search
itself: the app searched French Google, you search English Google. Now, if the French price is
still missing after everything else, it also searches the link on English Google, exactly like you
do (still only trusting the page with that product's id in its link).

If a price ever comes back wrong or blank again: Settings → **Copy what Google returned** (under
the Serper token) and paste it to Claude. It's every search the app ran for the last product you
checked and exactly what came back, so the cause can be seen instead of guessed.

---

## 2026-11-11 — Chanel FR price: reading what Google actually shows

Googling a Chanel link shows its French price straight away, but the app came back blank. Three
reasons, all fixed:

- **The price line under the result was never read.** Google often shows a product's price on its
  own line ("11 400,00 € · En stock") rather than in the description text, and the app only read
  the title and description. It now reads that line too, for every brand.
- **The UK page counted as the French one.** Chanel's UK and French pages are on the same site
  with the same product id (A01112B26277UE703), so the French search could land on the UK page,
  find a £ price, and stop there without ever looking for the €. Now it prefers the French page and
  keeps searching (by product id next) until it has a € price.
- **Numbers in the name.** "Sac classique 11.12 … 11 400,00 €" read as €111,211,400 because the
  "11.12" was joined onto the price. A price now has to look like one (1,090 / 11 400 / 990,00).

---

## 2026-11-11 (late night) — FR price found more often

Some products found the French page but left the FR price empty. For brands that translate the
words in their links (Chanel, Gucci, Balenciaga, Moncler, Burberry), the app checked the French
search result against the English words of the link, so it never recognised the right French page.
It still used the price when Google's preview happened to show one, but when it didn't, it skipped
its backup searches (searching by product code, then Google Shopping), and you had to look it up
yourself. It now checks by the product code, which is the same in both languages, so those backup
searches run. Also, after a scrape the app no longer runs its price and photo searches at the same
time, which can make Google return the wrong results.

---

## 2026-11-11 (night) — Tidier trip page, a hide button, "Active Paris Trip"

- **Expenses instead of a details list.** The dates are already on the big card, so the Start/End/
  Flight/Hotel list is gone from the page. Flight and hotel now show as one **Expenses** total; tap
  it to see each one. To change anything, tap **Edit trip details**, which opens a sheet with all
  four fields.
- **Hide button on the trip page.** "New product" no longer sits in the top right of the trip page
  (it only shows on Prices now, where it reopens the search bar). In its place is the eye button,
  which hides net profit, items, revenue, profit and expenses. While they're hidden, profit is no
  longer green or red anywhere, so the colour can't give it away.
- **"Active Paris Trip".** Once the countdown runs out, the trip page and the Home widget say
  "Active Paris Trip", with a small "DAY 2 OF 3" (or "TODAY" for a one-day trip) above it.

---

## 2026-11-11 (evening) — A much better trip page, Settings moves to Home

### Trip page redesign

Opening a trip (from the Home widget or the Trips tab) now leads with the same dark Paris-at-night
card as the widget: "Paris in 9 days" (or ACTIVE TRIP in green, or PAST TRIP), the dates and how
many nights. Under it, your net profit in big figures, then items, revenue and profit. The dates
and flight/hotel costs sit in a tidy list you tap to edit, and the products have their own section
with "Paste a link" and "From catalog" buttons.

### Settings is a Home widget now

Settings is gone from the bottom bar, which is now Home, Prices, Catalog, Clients and Trips. Open
it from the full-width Settings widget at the bottom of Home, and "‹ Home" takes you back.

---

## 2026-11-11 (later) — A proper Home screen

The app now opens on a new **Home** tab, first in the bottom bar (Home, Prices, Catalog, Clients,
Trips, Settings). It has the KICKBROS HUB heading, your trip widget straight underneath, since
it's the time-sensitive one, then four widgets, two per row: Prices, Catalog, Clients and Trips.
Tap one to jump there. The trip widget is now dark: Paris at night, with a softly lit Eiffel
Tower, and deep green while a trip is on. The Prices tab is now just called "Prices", and the ☰
brand filter only shows on Catalog, the only place it does anything.

---

## 2026-11-11 — Trip widget on the home screen, straight into a new trip

### Trip widget on the home screen

The top of the home screen now shows your next trip as a widget: "Paris in 9 days" (or
"tomorrow"), with the dates underneath. While you're on a trip it turns green and says "Active
trip". If one trip is on and another is coming up, both show (two at most). Past trips don't
show, and with nothing planned it says "No trips planned" and takes you to Plan next trip. Tap a
trip to open it. Days are counted on UK time, so the countdown changes at midnight.

### Creating a trip opens it

"Create trip" already opened the new trip, but when you created it from Plan next trip's "Use
this trip", the Plan next trip screen stayed on top of it. Fixed. The button also can't be
double-tapped while it's saving.

---

## 2026-11-04 — Pick your own days, and "Update now" fixed

### Fix: "Closest available" could show an afternoon flight

"Closest" had no limit, so a route's only option could be hours off and still appear. Now the
closest flight only shows if it flies back from 20:00 and still lands by 11:00. Anything further off
never appears, including ones already saved by an earlier scan. A day with nothing in those times
shows no card, and the app says it has no prices saved within your times, not that there are no
flights.

### Fix: picked days wrongly said there were no flights

The scan threw away any flight outside the 11:00 landing and 21:00–23:59 return, then the app said
that day had no flights. That wasn't true: Luton to CDG on Mondays has plenty, but the Tuesday
evening flight back leaves at 20:45, 15 minutes too early, so all of them were dropped. Every route
and day now keeps its closest flight. It's marked "Closest available" with what's off about it, and
flights that fit your times still come first. The app no longer says a day has no flights. Rate
limits from the flight search also get retried properly now, and can't wipe a day's saved prices.

### Fix: "Update now" looked like it did nothing

Tapping it did start a real scan, but the screen read the *previous* scan's "finished" status
before the new one had got going. The progress bar flashed "Updated" and disappeared within a
second, the button came straight back (making it easy to pay for a second scan by accident), and
the new prices never loaded on screen. Now the bar says "Starting scan..." until the new scan
really begins, then shows its real progress, and loads the new prices when it finishes.

### Pick the days you can go

The Month filter on Plan next trip is now a calendar: tap the days you can fly out (Monday to
Thursday, up to 60 days ahead, flying back the next day) and you only see trips for those days.
They're remembered on that device. "Update now" scans flights for just the days you picked, so it
uses far fewer flight searches than a full scan (hotels are still all refreshed), and the
confirmation tells you what it'll scan. With nothing picked it scans every Mon–Thu in the next 45
days.

The automatic Thursday scan still covers Mon/Tue/Wed only, so a Thursday shows no prices until you
tap "Update now".

---

## 2026-10-04 — Weekly Thursday scans, 45-day window, "Update now" with live progress

### Trip scan now runs weekly, on a 45-day window

The flight/hotel price scan was running every 3 days across a 61-day window; it now runs once a
week, every Thursday at 06:00 UTC, and only covers the next 45 days. Older rows beyond that
window from earlier scans are left alone, not deleted — they just stop refreshing.

### "Update now" button on Plan next trip

You can trigger a fresh scan on demand from the Plan next trip screen instead of waiting for
Thursday. It asks for confirmation first (it costs real money), then kicks off the same GitHub
Action the schedule uses. A thin progress bar at the top of the screen tracks the real scan
progress (not a fake timer) while it runs — the existing flight/hotel options stay fully visible
and usable the whole time, and only get replaced once the fresh data is in. Needs a GitHub
personal access token saved in Settings (Actions: read & write on this repo only).

### "Last updated" on every option

Every flight/hotel card now shows how long ago that price was actually checked (e.g. "Last
updated: 2 days ago"), so it's clear which prices are fresh and which are from an older scan.

---

## 2026-08-19 — Three new brands, better auto-fill, missing-FR-price fix

### New brands: Hermès, Prada, Loro Piana

All three now work the same way as the existing brands — paste one link, get both. Hermès
scrapes live like Gucci/Moncler. Prada and Loro Piana go through the same guided manual-entry
flow as Dior/Louis Vuitton (open both listings, type what you see) since their sites block
automated checks. For Hermès and Loro Piana specifically, the app can't always work out the
second listing's link on its own from the URL alone — when that happens it now first tries to
find it via the same Google search the app already uses elsewhere (checking both the normal and
sponsored results), and only asks you to paste the missing link yourself — pre-filling whichever
one you already gave — if that comes up empty.

### Fix: FR price sometimes came back empty on manual-entry brands

The Google-assisted auto-fill (used for Dior/LV and the new Prada/Loro Piana) was more likely to
miss the FR price than the UK price — it wasn't telling Google to search in French, and it
trusted whatever the top search result was even when that result was the wrong page entirely.
Both fixed.

### Fix: Dior (and other manual-entry) checks sometimes named the product just "Dior"

Same root cause as the FR price bug above, one layer deeper: even after the fix, a "right
domain" search result isn't always the right *page* — when Google hasn't indexed the specific
product page, the only same-domain result on hand can be the brand's own homepage, with a title
that's just the bare brand name. That was getting filled straight into the product name field.
Now it looks for a result that actually looks like a real product page first (own site
preferred, but a reseller's real listing beats the brand's blank homepage), and separately,
never fills the name field with something that's just the brand name on its own — it leaves the
field empty for you to type instead, which was always more honest than a fake-looking entry.

### Every brand now gets a second chance before asking you to type

If a live scrape (Gucci, Moncler, Balenciaga, Goyard, Hermès) comes back without a price on one
or both sides, the app now automatically tries the same Google-assisted lookup the manual-entry
brands use before giving up — typing something in by hand is the last resort now, not the first
response to an incomplete scrape.

---

## 2026-08-19 — "Plan next trip" launched, plus navigation and polish fixes

### New: Plan next trip

The big addition this round — a screen (Trips tab → **Plan next trip**) that automatically
scans for the cheapest valid 24-hour Paris trip in a given month: land by 11:00, one night,
depart 21:00–23:59 the next day, flying out Mon/Tue/Wed only from Southend, Luton, or Stansted
into CDG or Orly.

- Runs entirely in the background on a schedule (flights via Duffel, hotels via Booking.com) and
  writes results to your database — opening the screen is instant, no live searching or waiting.
- Filter by hotel tier — **All / Standard / Luxury** — via a new pill-style selector, or switch
  to **Cheapest Per**, which shows one card per tracked hotel (its own best deal for the month)
  instead of just the overall cheapest 15.
- Results show the full date range (e.g. "Tue 25 Aug – Wed 26 Aug"), a hotel photo, and the tier
  badge. "Use this trip" pre-fills the New Trip form so you can review before creating anything.
- Tracking 18 named hotels around Rue Saint-Honoré / the Louvre, split 9 Luxury / 9 Standard.
- A handful of real bugs were caught and fixed while building this: flight times were briefly
  getting stored in the wrong timezone (making valid flights look invalid), hotel prices over
  ~£1,000 were being parsed wrong (Booking.com uses a "." as a thousands separator, not a
  decimal), and stale flight data was lingering after a route stopped being valid. All confirmed
  fixed against live scans.
- Two of the 18 tracked hotels currently show little or no pricing — confirmed this is
  Booking.com not exposing availability for those specific listings right now, not a bug on our
  end. They'll reappear automatically once that changes.

### Navigation and polish

- Fixed a few places missing a way to back out: the New Trip modal and a reopened catalog item
  both now have a proper X/back button.
- Fixed catalog items silently reordering themselves when you revisited the list, and the trip
  dock jumping around while editing.
- Renamed the Prices tab heading to **KICKBROS HUB** and dropped the old disclaimer footnote.
- Added an intro splash screen with the white KB logo on launch.

---

## 2026-08-17 (later) — Trips became a calendar, plus a couple of real bugs fixed

### Trips tab redesign

- Trips is now a proper **month calendar** instead of a list — opens on today's real month.
  Tap the month name to jump to any month/year via a picker.
- Days covered by a trip show as a solid green bubble — a single day is a full circle, a
  multi-day trip is a connected pill, like highlighting a word in a word search.
- A "previous trips" strip now sits above the bottom tab bar (same idea as the "paste a link"
  bar on Prices) for quick access to any trip regardless of what month the calendar's showing.
- Trip Detail now has editable Start/End date fields, and "New trip" collects them up front —
  this is what feeds the calendar highlighting above.

### Two real bugs found and fixed while double-checking your last few requests

- **Profit wasn't actually green** — a CSS rule was scoped to the wrong container, so it was
  quietly falling back to grey everywhere except the Trips summary line. Fixed and confirmed
  live.
- **One duplicate catalog entry** — a Louis Vuitton item had two rows (an old "stock" one with
  no image, a newer "sold" one with an image). Found it, kept the more complete row, deleted
  the stale one.

Also: what looked like the earlier fixes "not working" for a bit was actually GitHub itself
having a partial outage that blocked the site from redeploying for a few hours — nothing wrong
with the app, just stuck on an old build until GitHub's service recovered.

---

## 2026-08-17 — First update (everything since CLAUDE.md was written)

CLAUDE.md was written right after the dark-mode/one-screen-card redesign. Everything below has
happened since then.

### The catalog moved to a shared cloud database

- Replaced the old "History" (saved only in one browser's storage, so your phone and laptop
  never saw the same list) with a shared **Catalog**, backed by Supabase — every check you run
  now shows up on every device.
- Imported your old Excel trip-tracking sheets and the older "Sheet1" master list into it, with
  duplicates removed and Goyard's pricing rule respected (it sells at French retail, not the
  usual margin formula).
- Added Quantity, Total profit/spend, and a Stock/Sold/Missed-sale status to every item.

### Settings, filtering, and search

- Settings (your API tokens, Supabase login, pricing rules) moved out of a popover into its own
  bottom tab.
- The top-left icon now opens a brand filter for the Catalog.
- Added a live search bar to the Catalog.

### A dedicated Trips tab

- New **Trips** tab, listing your real Paris trips (anything shaped like "PARIS \<month>
  \<year>") with item counts, revenue, and profit.
- **New trip** button lets you start a trip from scratch — name it, set the flight cost and
  hotel cost, and it opens straight into that trip.
- Inside a trip, you can add products two ways: paste a link (same as the main Prices screen)
  or pick something already in your Catalog. Net profit automatically accounts for flight +
  hotel cost.
- The product card's sale price is now directly editable — this is where you record what an
  item actually sold for on a trip, rather than just the calculator's suggestion.

### Bug fixes

- **Images not saving** — fixed on two fronts: a timing bug where checking a new product before
  the previous one's image finished loading would silently drop it, and a missing database
  column that was blocking every image (and, it turned out, every other edit — name, price,
  everything) from saving at all. Both are fixed and confirmed working now.
- **Duplicate catalog entries** — re-checking the same product used to create a brand new row
  every time instead of updating the existing one. Found and cleaned up a real example of this
  in your catalog (one item had been checked 4 times, leaving 3 empty duplicates behind).
- **Search bar occasionally missing** — on a completely fresh page load, the "paste a link" bar
  at the bottom could fail to appear until you tapped another tab first. Fixed.

### Catalog now shows less clutter

- Removed the "Clear catalog" button — too easy to hit by accident with how much is in there
  now.
- Each catalog row now just shows the numbers that matter — FR price, UK price, sale price, and
  profit (in green) — no brand label, no status tag cluttering the row.
