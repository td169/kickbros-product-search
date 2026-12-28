# KickBros Wednesday scout: the cloud task

This is the prompt for the Claude Code **cloud** scheduled task "KickBros Wednesday scout"
(every Wednesday, 10:35 UK time, on this repo). It's also what to follow for a test run by hand.

**Read `docs/content-rulebook.md` first: its rules apply to everything below.** This file only
says how to do a run. Never print, log or commit a key. Never commit anything from
`~/.kickbros-content/` (other people's photos and posts): it's outside the repo on purpose, and
nothing in this task changes files in the repo.

The environment must have `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `APIFY_TOKEN` and
`SERPER_API_KEY`. If one is missing, stop and say which.

A test run is limited: when the person starting the run says "limit N", pass `--limit N` to
`start`.

**Runs started from the Hub's "Run it" button** (Content → Run it → how many players) run as the
GitHub Actions job `.github/workflows/content-scout.yml`, Claude Code on the owner's Claude plan.
The job opens the run row first (so the Hub can follow it) and its prompt says how many players and
which row: then step 1 is `start --players N --run <row id>`, which makes N pitches however full the
pool is (each a different player), and uses that row instead of making a new one. Its tools are
limited to the scout script, reading the docs, scripts and run folder, and writing in the run
folder; every step it takes is kept on the run row and listed on the Hub's run card. Nobody can
answer questions during it: when an item can't be identified exactly, it's Needs photo.

---

## 1. Start

```bash
node scripts/content/scout.mjs start            # or: start --limit 3
```

It reads Players and Sources from the Backlog sheet (through the `content-sheets` function),
archives pitches nobody picked within 4 weeks, and says how many pitches to make
(`pitches_to_make`: the pool is topped up to 21, or the number asked for with `--players`).
**If it's 0, skip to step 6** and say the pool is full. It also lists the fit-ID accounts, Weekly players, style sites, the Watchlist, how many
pitches each player already has in the pool (for spread), and `memory_file`: every sighting so far,
for "seen again".

## 2. Instagram

```bash
node scripts/content/scout.mjs fetch --per-account 6
```

Reads the fit-ID accounts (12 posts each at most) and every Weekly player's account (6 each), last
7 days only, at Apify's detailed level (every carousel slide, tagged accounts). Add `--clubs 10`
for the first 10 club accounts when the week is thin (fewer than about 2 good fits per pitch
needed). It downloads every slide to the run folder and writes `posts.json` (account, date,
caption, tagged accounts, the slide files; each slide also has its own `tagged` list, since a
club's "fits" carousel tags a different player on each slide). Posts read in an earlier run are left
out. If `posts.json` needs rebuilding, `fetch --reuse` rebuilds it from this run's Apify results
without paying for them again.

Then **look at every slide** (open the image files). For each one with a designer piece on a
footballer:

- **Who:** from the posting account, the tagged accounts or the caption. Never from a face. Nobody
  named: log it as "Player not tagged"; it can't be a pitch.
- **What:** every designer item each person wears or carries (whole-photo rule), each its own
  sighting. Check `memory_file` first: an item seen before is a "seen again", not a new row.
- Kit, boots, gifted and not-for-sale pieces are left out (rulebook).

## 3. Fill the gaps (only when needed)

- **A pitch with no usable Instagram photo** (too small, watermarked, cropped badly):

  ```bash
  node scripts/content/scout.mjs images --query "Lamine Yamal Louis Vuitton Speedy"
  ```

  It already refuses agency/stock sources and anything under 1080px on the short side. Open each
  file it kept: anything with a watermark is out. The credit is the page it came from.
- **Style sites** (Sources): `search --query "site:highsnobiety.com <player> <brand>"` to identify
  items or find facts. A style site's article counts as a source: log every person and item in it
  (whole-article rule).

## 4. Identify each item exactly, and link it

For every item that will go on a slide:

1. Exact model, colourway, leather, hardware. If you can't be sure from the photos and captions,
   its status is **Needs photo** and it stays off the slides. **Never guess.**
2. Its **UK and FR** product pages on the brand's own site:

   ```bash
   node scripts/content/scout.mjs search --query "site:dior.com <model> <colour>" --gl gb
   node scripts/content/scout.mjs search --query "site:dior.com <model> <colour>" --gl fr
   node scripts/content/scout.mjs page --url <a candidate>
   ```

   `page` shows the page's own name, image, sku and price (many brand sites block it: then go by
   the search result's title and link). The colour, leather and hardware must match. No brand shop
   online: a big retailer (Mytheresa, END., Harrods, Selfridges, SSENSE, MR PORTER, Watches of
   Switzerland). Status: Built / In store only / Can't link / Archive (+ the closest current
   alternative) / Needs photo.
3. **One short, true fact** (history, material, a detail) from the brand or a reputable site, with
   the source link. Under 160 characters. Never invented.
4. Up to 3 **similar products from the same brand** we could get instead (`similar`: name and UK/FR
   links), for the "We can also get" strip. Brand pages only.

## 5. Write the pitches and save them

Make `pitches_to_make` pitches at most (fewer is fine when the week is thin; say why). Spread them:
no player twice in one run if anyone else qualifies, and favour players with nothing in the pool.
Each pitch: one named player, the best photo(s), every identified item, a one-line hook, a format.

Write `~/.kickbros-content/<run id>/pitches.json`:

```json
{
  "pitches": [{
    "player": "Luca Williams-Barnett",
    "club": "Tottenham Hotspur",
    "age": 18,
    "format": "Fit File",
    "title": "The Matchday Issue: Luca Williams-Barnett",
    "hook": "Youngest Spurs PL scorer since Bale, and moving like it",
    "priority": "High",
    "spotted_on": "2026-12-20",
    "cover": {
      "issue": "The Matchday Issue",
      "kicker": "The pre-match fit of",
      "line_left": "Youngest Spurs PL scorer since Bale",
      "line_left_sub": "and moving like it",
      "inside": "The wardrobe of Spurs' young superstar",
      "photo": 0, "focus": { "x": 0.5, "y": 0.45 }
    },
    "photos": [
      { "file": "posts/DhQblDYCNTS/01.jpg", "credit": "@spursofficial", "platform": "instagram",
        "source_url": "https://www.instagram.com/p/DhQblDYCNTS/?img_index=1", "natural": false }
    ],
    "items": [{
      "brand": "Goyard", "name": "Boston 45", "kind": "bag", "label": "The bag",
      "detail": "Black Goyardine canvas, black leather trim",
      "status": "In store only", "url_uk": null, "url_fr": null,
      "line": "Carried into the Tottenham Hotspur Stadium on his matchday debut.",
      "fact": "A barrel-shaped duffle with a double zip; Goyard has been on Rue Saint-Honoré since 1853.",
      "fact_source": "https://www.goyard.com/...",
      "new_season": false,
      "photo": 0,
      "focus": { "x": 0.3, "y": 0.6, "zoom": 1.4 },
      "zoom": { "x": 0.27, "y": 0.62, "r": 0.09 },
      "similar": [{ "name": "Bowling 45", "url_uk": null, "url_fr": null }]
    }]
  }],
  "sightings": [{ "spotted": "20 Dec 2026", "spotted_on": "2026-12-20", "player": "Luca Williams-Barnett",
    "what": "Goyard Boston 45, black", "where_seen": "Spurs arrivals, slide 1",
    "link": "https://www.instagram.com/p/DhQblDYCNTS/?img_index=1", "photo_credit": "📸 @spursofficial",
    "priority": "High", "status": "In store only", "notes": "", "pitch": 0 }],
  "celebrities": [],
  "seen_again": [{ "id": "<sighting id from memory_file>", "note": "Seen again 20 Dec (Footballer Fits, slide 3)" }],
  "new_players": [{ "name": "New Player", "instagram": "https://www.instagram.com/newplayer/", "notes": "Spotted in Footballer Fits, 20 Dec" }]
}
```

- `photo`, `focus` and `zoom` use the photo's own coordinates, 0–1 from the top-left. `focus` is
  where the item slide's crop centres (`zoom` 1 = the whole photo fits, 1.5 = closer); `zoom` is
  the proof detail (logo, stamp, hardware) for the circle, `r` its radius as a share of the photo's
  width. The cover's `focus` keeps the face below the masthead (top ~14% of the slide). A cover
  photo already the slide's shape (4:5, like most Instagram posts) can't be cropped lower, so when
  the head is in its top ~15%, set `"drop"` in `cover` (0.08–0.2, a share of the slide's height):
  the photo moves down by that much and the gap above is filled with the same photo blurred.
- `natural: true` when the photo has an Instagram filter on it (the Hub takes it off).
- `sightings[].pitch` is the index of the pitch it was built into; leave it out otherwise.
- Every item seen goes in `sightings` (whole-photo rule), even the ones not on a slide.
  Non-footballers go in `celebrities`. A footballer not on Players goes in `new_players` too
  (Watchlist).

Check it, then save:

```bash
node scripts/content/scout.mjs save --file ~/.kickbros-content/<run id>/pitches.json --dry-run
node scripts/content/scout.mjs save --file ~/.kickbros-content/<run id>/pitches.json
```

## 6. Finish

Write a short summary for reading on a phone (`~/.kickbros-content/<run id>/summary.md`):
pitches added and rolled over, players covered, the best 3 with their hooks, items left as "Needs
photo", "Player not tagged" sightings, any Watchlist player with 3+ sightings ("add him to Weekly
or Monthly?"), and the cost (the `apify_usd` and Serper searches `finish` prints).

```bash
node scripts/content/scout.mjs finish --summary-file ~/.kickbros-content/<run id>/summary.md
```

It saves the summary for the Hub and mirrors everything to the Backlog sheet. If anything failed
part-way, run `finish --failed` with what happened in the summary. Then, if a push-notification
tool is available, send the summary's first lines. Don't commit or push anything.
