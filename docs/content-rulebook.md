# KickBros Content: Setup and Rulebook

**Status:** updated 22 December 2026, for the Hub's Content tab and the cloud scout.
**Goal:** a steady backlog of footballer "fit" content (Instagram carousels; video later) with no
daily prompting. The scout finds the fits and turns them into **pitches**; every day the Hub's
Content tab offers 3, we pick one, check the prices, and download the finished carousel.

This file is the rulebook the weekly scout follows (`docs/content-scout-task.md` is its step-by-step
task) and the reference for how posts look. Where the two older documents disagree with this one,
this one wins. How the code works is in CLAUDE.md, "Content".

---

## 1. The system at a glance

```
Scout ("Run it" in the Hub, how many players; or a weekly schedule)
   │  Instagram (Apify) → Google Images (Serper, fallback) → style sites
   ▼
Sightings + Items + pitches, in Supabase ──► mirrored to the KickBros Backlog sheet
   ▼
Hub → Content: 5 options a day ──► pick one ──► prices filled in by the Hub's own check
   ▼
Review: edit prices, names, facts, cover lines, photo, zoom, order, dark/light
   ▼
Download the slides (zip) + caption ──► we post ──► "Mark as posted"
```

**One home per thing.** The Hub (Supabase) is the source of truth. The Backlog sheet is a mirror
of it, rewritten after every scout run and whenever a pitch is picked or posted, except **Players
and Sources**, which we still edit in the sheet and the scout reads from there at the start of
every run. Anything typed into the other tabs is overwritten by the next mirror (the Hub keeps a
copy of each tab from before every overwrite).

---

## 2. The weekly scout

| Setting | Value |
|---|---|
| Runs as | A Claude Code **cloud** scheduled task on this repo (the Mac doesn't need to be on) |
| When | Every Wednesday, 10:35 UK time |
| Needs | An environment with the Apify, Serper and Supabase keys, and network access to those APIs (see CLAUDE.md, "Content", for the setup list) |
| Notification | Push notification with the summary, when available; the summary is always in the Hub |
| Replaces | The old desktop "KickBros Wednesday scout" task: turn that off after the first good cloud run |
| On demand | **"Run it"** in the Hub (Content): choose how many players (1 to 15), and the scout makes that many pitches, each a different player, however full the pool is. It runs as a GitHub Actions job, Claude Code on our Claude plan, and the Hub shows its progress, then its summary and every step it took |

### How many pitches

**At most 21 new pitches a week.** The scout tops the pool up to 21 *available* pitches (not
picked, not archived). If 9 rolled over from last week, it makes 12. If the pool is already at 21,
it makes none and says so. Pitches nobody picked within **4 weeks** move to Archive (still
searchable in the Hub, never deleted).

### Sources, in order

1. **Instagram, through Apify's Instagram Post Scraper** (our Apify key). Last 7 days only, every
   carousel slide at full resolution, captions and tagged accounts. In this order: the fit-ID
   accounts in Sources (Footballer Fits, Kicks Force and any added), every **Weekly** player's own
   account, then club accounts if there's room. A small number of posts per account keeps a run
   cheap (about $0.0027 a post on Apify's free plan).
2. **Google Images through Serper, only as a fallback** (a pitch with no usable Instagram photo).
   At least 1080px on the short side. **Never** from agency or stock sources (Getty, Alamy,
   Shutterstock, Reuters, AP, PA, AFP, Imago, Sipa, Mirrorpix, Offside, Action Images, Backpage,
   ProSports, Icon Sport, Panoramic, Bestimage, Splash, Backgrid, Zuma, NurPhoto, DPA, ANP, Kyodo,
   EFE, LaPresse) and never a watermarked image. The page it came from is kept for the credit.
3. **Style sites** in Sources (Esquire, GQ, Highsnobiety, SCMP Style, Hello! Fashion, PurseBlog,
   Hypebeast, Vogue, Complex, Footwear News, Buro 24/7): articles, for identifying items and facts.

Monthly players are checked through articles only, on the first Wednesday of the month.
Instagram is read only: no likes, follows, comments or messages.

### Who it is

Names come from the account that posted, the tagged accounts or the caption. **Never from
faces.** A photo with nobody named is logged as "Player not tagged" and can't become a pitch until
we fill the name in.

### Sightings (unchanged rules)

- **Whole photo:** every designer item each person wears or carries is its own row (bag, trainers,
  belt, watch, jacket, glasses), with a link to the exact slide.
- **Whole article:** if one item comes from an article, every person and every designer item in it
  is logged. Footballers go to Sightings; everyone else (actors, musicians, partners) to
  Celebrities.
- **Spread:** no single player (e.g. Lamine Yamal) should dominate a week's pitches.
- **New players:** a footballer not on the Players list is still logged and added to Players as
  **Watchlist** with a note. Watchlist players aren't scouted, just counted.
- **Dates:** "Spotted" is the date the photo or article was published, not the run date. A
  reposted old photo is "Older photo (reposted <date>)". Never invent a date.
- **Memory:** before adding, check Sightings, Archive and Celebrities. The same item seen again gets
  "Seen again <date> (<where>)" in its Notes and a higher priority. A new colourway of the same
  model is a new row.
- Kit and boots are never logged. Sponsor items stay only if that exact item is sold in the brand's
  normal store. Gifted or not-for-sale pieces are left out.

### Pitches

A **pitch** is one player + the best photo(s) + every designer item identified in them + a
one-line hook + a suggested format:

| Format | What it is |
|---|---|
| Fit File (Matchday Issue) | One player: his fit |
| Collection | One player's bags or wardrobe |
| Brand Edit | One brand across players |
| Colour Issue | Every colour of one item across players |
| Versus | Two players, or two takes on one item |
| Top 5 | A ranking |

Most pitches are single players. A Brand Edit or Colour Issue across players is fine when the
sightings support it.

### Identifying items: never guess

Each item is identified **exactly** (model, colourway, leather, hardware) and gets its **UK and FR
product links** on the brand's own site (or a big retailer when the brand has no online shop).
Status, as before:

- **Built:** exact colourway link found (colour, leather and hardware match).
- **In store only:** Hermès, Goyard, Chrome Hearts, Audemars Piguet and similar. No link.
- **Can't link:** identified, but the brand's site blocks us, or it's resale only.
- **Needs photo:** can't be identified exactly. **Left off the slides**, never guessed.
- **Archive:** discontinued. Shows "ARCHIVE", plus the closest current alternative.

Each item also gets **one short, true fact** (history, material, a detail) from the brand or a
reputable site, with its source link stored. The source never appears on a slide.

### Summary

Every run ends with a short summary: pitches added, pitches rolled over, players covered, the cost
of the run (Apify in dollars, Serper searches), and any Watchlist player with 3+ sightings ("add him
to Weekly or Monthly?"). It's saved so the Hub shows it, and sent as a push notification when
available.

**Never:** post to social media, invent dates, items, links, prices or facts, or name anyone from
their face.

---

## 3. Every day in the Hub (Content)

- The Content tile on Home shows **today's 5 options**, five different players where possible,
  freshest and highest priority first. Each can be previewed before picking.
- Pick one: it becomes today's post. The others go back into the pool for later days.
- We can also skip a day, pin a pitch to a date, or open the whole pool and pick any pitch.

---

## 4. Pricing (filled in by the Hub, checked by us)

When a pitch is picked, the Hub runs its normal price check on each item's UK and FR links (the
same code as the Prices tab), and each item becomes (or is linked to) a catalog product.

| Figure | Where it comes from |
|---|---|
| **Our price** | Shown against a market price (the brands below, In store only, Archive): **10% under its market price** (the client price, as on the card and in lookbooks; user, 2026-12-27). With no market price yet: the Hub's sale price for that product (the catalog's, else the card's normal suggestion) **+ 10%** until there is one. Shown against retail: **5.3% off UK retail**. Always to the nearest £5 (ends in 0 or 5). "We can also get" products the same way, by brand |
| **Comparison** | UK retail, except **Chanel, Goyard and Hermès** (editable in Settings), which use the **market price** (the catalog's Market price) |
| **Market price** | The **lowest new price on Google Shopping** from our sellers (Settings → "Market price: new from", starting with astyla, Crepslocker, Instakicksz, StockX). Used and pre-owned listings never count. Found by itself when a post is priced and the catalog has none; never replaces one already there |
| No market price yet | "Market price: to confirm", and the slides can't be downloaded until it's filled in |
| In store only (Goyard, Hermès) | Retail shows "In store only"; market price and our price still show |
| Discontinued | "ARCHIVE" |

Every price can be changed on the review screen before download, "We can also get" products'
included (the strip itself shows only their name and our price). A changed market price
is saved to the catalog product; a changed "our price" is saved to that post only, never to the
catalog, trips or other posts.

---

## 5. Style (from the Matchday Issue, December 2026)

The blueprint is the first issue (Luca Williams-Barnett), dark and light. It isn't in the repo (it
has a player's photos); the Hub's templates are drawn from it.

**Overall:** a clean magazine look, not meme-style. Every post comes in a **dark** and a **light**
version, and in two sizes, chosen on the review screen before downloading: **1080×1350 (4:5)** for
the feed and **1080×1920 (9:16)** for stories and TikTok. The 9:16 version is laid out for its
height (taller photos, the footer at the bottom, a bit bigger prices), not the 4:5 slide with space
added around it.

**Length:** the cover, the item slides, then the closing slide. Never more than 20 (Instagram's
limit). **Items of the same brand share a slide, up to 3 on one** (like the blueprint's Dior
Oblique page): the Hub does this by itself, keeping items from the same photo together, and an
item can be given its own slide (or the whole post set back to one item per slide) on the review
screen. Different brands never share a slide.

**Cover, in one of four styles** (chosen on the review screen or in the preview; the post keeps its
own, and a new post starts with the last one chosen on that device):
- **Classic** (the blueprint's, below).
- **Matchday**, a football programme: a black title band with the KB crest and KICKBROS (the photo
  starts under it, so the title is never on a head), a cream "Team sheet" listing the pieces with
  "Every price inside →", the first name small and the surname as big as it fits.
- **Gallery**, a print on paper (follows dark/light): the serif masthead, the photo framed with
  nothing over it (its own crop), the name in serif and "Inside" with the pieces underneath.
- **Spotted**: KICKBROS up the left edge, the cover line top right, and each piece (4 at most)
  ringed on the photo with a line to its label. A ring sits on the piece's own circle spot when its
  photo is the cover photo, or where it's tapped on the cover; a piece not in the cover photo gets a
  label without a ring.

Every style keeps the issue and season strap, the photo credit, SWIPE and the "pre-match fit of"
line, and has its own 9:16 layout. **Classic:**
- Serif **KICKBROS** masthead, always fully visible (drawn over the photo, never behind a head).
- Top strap: the issue's name (e.g. "THE MATCHDAY ISSUE") and the season ("2026–27 SEASON"). No
  "Nº" or month.
- Cover lines on the photo with a soft shadow (e.g. "INSIDE: The wardrobe of Spurs' young
  superstar").
- "The pre-match fit of" + the player's name big at the bottom, club and age underneath.
- KB logo bottom right, "SWIPE →" under it.

**Item slides (an item on its own):**
- The photo, with a circle zoom on a proof detail (logo, stamp, hardware) **beside** the photo,
  never covering it.
- Item number (numbered across the whole issue), name, the short fact.
- **Price breakdown:** Retail or Market price (section 4) and **Our price** in the outlined box.
- **"We can also get":** 2–3 similar products from the same brand, smaller, each with its name and
  our price. Catalog products first. Product photos only, no people.
- "New season" label where it's true.

**Shared slides (2–3 items of one brand):** the photo across the top (the one they share, with a
numbered dot on each item; or each item's own photo side by side), then the title ("The Goyard
collection", editable) and a column per item: circle zoom, number, name, Retail/Market price and
**Our price** in the outlined box. One fact underneath. No "We can also get" strip and no italic
line: those come with an item's own slide.

**Closing slide, always "Sourced & similar":** a clean grid of **our own photos** of the same
brands as the issue, from the Hub's **Our photos** library. If there aren't
enough for a brand, the Hub says so; brand photos are never used to fill it. Then "Seen it on a
player? We'll source it. Send us a message", the disclaimer ("Prices may vary depending on
availability. KickBros is not affiliated with or endorsed by any of the brands shown.") and
@kickbrosofficial.

**On every slide:**
- **No links.**
- Every slide that shows prices has a small **"Prices subject to change"** note, about 45% opacity,
  bottom right, just above the KB logo.
- The photo credit bottom-left: the coloured Instagram or TikTok icon and the handle. Watermarks
  are cropped out and replaced by our credit.
- Natural colours: an Instagram filter is taken off ("Natural colour" in the review screen).
- A photo is never shown twice with the same framing: with one photo, each item slide crops in on
  its own item.

**Caption:** opens like a football magazine in **30 words at most** (the issue and its number, "THE
MATCHDAY ISSUE #1", and the player as a headline, the hook, then "The team sheet:" with the brands and how many pieces), then the sourcing
line, the credits and the disclaimer. Editable and copied from the review screen. **Video** is out
of scope for now.

---

## 6. Copyright and credit

- Credit the source on every photo (icon + handle, bottom-left). If unknown, ask.
- Always transformative: crop, zoom, add analysis and pricing. Never repost a photo bare.
- No agency or stock photos (section 2), nothing watermarked.
- Photos are kept in a private Supabase folder for building posts. Never in this repo (it's
  public), never posted automatically.
- For players' own TikToks, prefer Duet/Stitch over downloading.
- Take a post down straight away if asked.
- Before posting at volume, consider checking with clubs' media teams or getting a one-off
  solicitor's opinion. (Not legal advice.)

---

## 7. The Backlog sheet

**KickBros Backlog** (its ID is a secret, `BACKLOG_SHEET_ID`, never in this repo). Shared with us
two and the Google service account only (Editor), **not** "anyone with the link".

| Tab | Written by | What's in it |
|---|---|---|
| Start Here | us | How the sheet works (left alone) |
| Weekly Runs | formulas | Each run's rows by "Logged on" date (left alone) |
| Sightings | the Hub | Footballers' spotted pieces, one row each |
| Items | the Hub | Built items with the exact link, UK price, alternative, Our price, Used in post, credit |
| Post Ideas | the Hub | Every pitch and post (Idea / Approved / In production / Posted / Dropped) |
| Players | **us** (the scout reads it; it only adds new Watchlist players) | Who to check and how often |
| Sources | **us** (the scout reads it) | Fit-ID accounts, style sites, clubs, national teams |
| Celebrities | the Hub | Non-footballers' pieces |
| Archive | the Hub | Skipped sightings older than 4 weeks, and archived pitches' sightings |

---

## 8. What we do by hand

| What | When |
|---|---|
| Open Content, pick today's post, check the prices, download | Daily |
| Fill in "Market price: to confirm" for Chanel/Goyard/Hermès items | When asked |
| Upload our own item photos to Our photos, tagged by brand | Whenever we sell or source something |
| Name the player on "Player not tagged" sightings | When the summary lists them |
| Move Watchlist players up in the sheet when they keep appearing | When the summary flags them |
| Add fit-ID accounts and style sites to Sources | When we find them |
| Post the carousel and mark it posted | Daily |
