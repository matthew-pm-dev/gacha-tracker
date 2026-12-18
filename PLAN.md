# Gacha Tracker — Project Plan

A web app that replaces hand-maintained spreadsheets for tracking gacha spending, pull currency and pull results across several games. Hosted on GitHub Pages; all user data stays in the user's own browser.

## Goals

1. **Fast, low-friction entry.** If logging a purchase takes more than a few seconds, it gets put off and forgotten. Dropdowns, smart defaults, remembered prices.
2. **Every calculation automated and correct.** Discounts, currency conversion, totals, pulls available, pity. No hand-maintained formulas, and unit tests on all of the maths.
3. **Data never gets lost.** Local storage plus layered backups (see below).
4. **One page per game**, each with its own rules: Zenless Zone Zero, Genshin Impact, Honkai: Star Rail, Honkai Impact 3rd, Arknights: Endfield, Arknights.
5. **Generic UI first, per-game themes later.** Styling uses design tokens (CSS variables) from day one, so a theme is mostly a token swap.
6. **Shareable later.** Nothing personal in the repo; anyone could use the hosted app with their own local data.

## Decisions made

| Topic | Decision |
|---|---|
| Hosting | GitHub Pages (public repo, static site, no server) |
| Storage | Device-local (IndexedDB in the browser). No cloud sync for now |
| Home currency | CAD. Alternate payment currencies, JPY for now (via VPN) |
| Tax | Per game and per channel. Endfield adds sales tax on top; HoYo prices are tax-inclusive; JPY prices include Japanese tax |
| Exchange rates | Fetched automatically for the purchase date. Optional per-entry adjustment to match the bank statement |
| Prices | Built-in, user-editable price list per game; it changes, so editing a price offers to update the default |
| First priority | Spend tracker + all calculations, conversions and discounts |
| Old data | Purchases imported from the ZZZ/Genshin/Endfield sheets (done, Dec 2026). Pull history comes with phase 4 |
| Pull tracking | Designed 2026-12-16 (see "Pull tracker design"). Real-time logging while pulling is the point; history-file import is a later extra for other users |
| Who codes | Claude does all the coding |

## Tech stack

- **Vite + React + TypeScript**, built and deployed to GitHub Pages by GitHub Actions on every push.
- **Hash-based routing** (`/#/game/zzz`) so reloading any page works on Pages.
- **IndexedDB via Dexie** for storage. All reads and writes go through one data module, so sync could be added later without a rewrite.
- **Zod** to validate imported and backed-up data.
- **Vitest** unit tests for every calculation.
- **Frankfurter** (European Central Bank rates, free, no key) for exchange rates, including historical rates by date. Cached locally.
- **Money stored as integer cents plus a currency code.** No floating-point rounding drift.
- **Installable as an app (PWA)** with offline support. Planned for phase 1–2.
- Charts: Recharts or ECharts (decided when we get to the dashboard).

## Keeping data safe

Browser storage can be lost: site data cleared, browser reset, profile corruption, or eviction when the disk is full. The layers:

1. **Persistent storage request** (`navigator.storage.persist()`), so the browser won't delete data under storage pressure.
2. **Automatic backups to a folder on disk** (File System Access API, Chrome and Edge). Pick a folder once; the app writes dated JSON backups after changes or daily and keeps the last N. A OneDrive/Dropbox/Google Drive folder gives an off-device copy at no cost.
3. **Manual export and import** (JSON), plus a visible "last backup: N days ago" warning. The fallback for browsers without layer 2.
4. **Restore points in the app**: automatic snapshots before risky actions (imports, bulk edits, upgrades).
5. **Versioned data format with upgrade steps**, so app updates never break saved data.

## How each game is described

Game rules are **settings, not code**. Adding a game should mostly mean writing one settings file.

- **Currencies and conversions.** Examples:
  - ZZZ: Polychrome 160 = 1 pull; Residual Signal 20 = 1 pull; Monochrome → Polychrome 1:1
  - Genshin: Primogem 160; Starglitter 5 = 1 fate; Genesis Crystal 1:1 with Primogems
  - Endfield: Oroberyl 500; Origeometry → 75 Oroberyl or 25 Arsenal tickets; Bond Quota 25; Arsenal 198 per pull
- **Purchasable items** with a category (subscription, battle pass, top-up tier, bundle, other), list price in CAD and JPY, and currency granted. Top-up tiers have a first-purchase double amount and a normal bonus amount.
- **Payment channels**: Official (CAD), Official web shop in JPY (VPN), Lootbar, LDShop, other. Each has tax rules and an optional default discount.
- **Banner types and pity rules**: soft/hard pity, 50/50 or 75/25, guarantee carry-over, spark/selector. Designed in Phase 4, after studying Arknights.

## Data model (first pass)

- **Purchase**
  - date, game, channel, patch version
  - amount paid and its currency, exchange rate used, home-currency amount (calculated) and adjustment (optional, from the bank statement)
  - line items: item, quantity, list price, currency granted, flags: *first-time double*, *gift received* (currency counts, spend doesn't), *promo/free*
  - bonus currency (e.g. HoYo web-shop bonus Primogems)
- **One payment covering several items** is split across them by list price automatically (the sheet's `30.61*0.4`).
- **Discount** = list price (tax-inclusive, CAD) − actual paid in CAD. Shown in $ and %, rolled up by item, category, channel, patch and month.
- **Currency snapshot**: amounts of each currency at a point in time. Pulls available are calculated from it, and the history shows savings over time.
- **Banner / pull log**: Phase 4.

## Features from the existing sheets to keep (and fix)

From ZZZ (the reference sheet), Genshin and Endfield:

- Totals by category: subscription, battle pass (normal and premium), each top-up tier with first-time double vs. normal counts, bundles.
- Spend per day and currency per day since the start date.
- A "last logged monthly card / battle pass" reminder, which becomes **"monthly card expires in N days"** and **"this patch's pass not logged yet"**.
- A discount log per order with the date and channel, now generated automatically from purchases.
- **Price changes over time** (ZZZ's monthly card went from $6.99 to $6.79). Prices are stored per purchase, not just on the item.
- Promos: free monthly card (100% discount), official 5% off, web-shop bonus currency.
- Gifted purchases (currency counts, spend doesn't).
- A consistency check (ZZZ's `J15`: discount log total = summary discount total). This becomes unnecessary because the app has one source of truth.
- **Genshin "Primogem bank and forecast"**:
  - pulls available from all currencies, with pity counters and guarantee state
  - **double top-up tracker**: which first-time-double tiers are still available, and the pulls/cost to buy them all
  - expected limited 5★s from current resources (average ~60 pulls / worst case 90)
  - generalized to every game, with an Endfield option to hold back 29 Origeometry for next patch's pass
- Stats such as cost per paid pull and paid vs. free pulls. Done properly per game this time; the sheet versions are templates for the kind of "fun stat" to add.

Spreadsheet bugs found (the app should make these impossible):

- **Endfield**: monthly card total uses a short `SUM` range (9 of 11 cards) and subtracts the discount twice, so the total is about $17 too low. One discount references the wrong row. Paid-pull stats use Genshin's 160 instead of 500.
- **ZZZ**: three bundles (Skyward Exploration, 4-pull, 6-pull: $23.37 list) have no total cell, so they're missing from the bundle and grand totals while their discounts are still subtracted.
- **All**: paid % + free % can add up to more than 100%.
- **Genshin**: the pulls section is still the ZZZ one (Master Tape, Polychrome).

## Where things stand (start here)

*Updated 2026-12-18, end of session. Everything below is pushed and live. The next agent starts in a fresh chat: read this section, then "Open questions for the user" and "Next fixes" below, and [docs/REFERENCES.md](docs/REFERENCES.md) before searching the web for game facts.*

- **Spend tracker and pull bank are done and in daily use** (the user uses Brave). The user says both are "completely usable". All six games track spending (Arknights is a barebones WIP until the user knows its shop).
- **Built this session** (details under Open items): HSR and Genshin estimated history files; HI3 B-Chip spending (Spend B-Chips form, B-Chips on hand, weekly/monthly equipment bundles with limit warnings, Monthly Card 3,130 with missed bonuses) and its history file; Overview rework (per-game cards with money + player sections, all-games per day with started-playing / first-purchase toggle, recent rate over 1/3/6/12 months, Share, "Show in" currency); per-game "started playing" date with a Summary toggle; Endfield Pulls extras (Bond Quota, next-banner bundle / Dossier / AIC Quota / 3-day login event).
- **Now: phase 4, pull tracking.** Design agreed 2026-12-16 (see "Pull tracker design" under Open items). Built and pushed 2026-12-16: game rules (4.1), storage v4 + sheet import (4.2), the Pull history tab (4.3). The user will verify it over real pull sessions. The user's 4 sheet pull tabs convert to `tmp/import/gacha-tracker-pulls-import.json` (781 pulls, real banner dates from the wikis; see `tmp/import/README.md`); loaded in the preview pane. **4.4 live manual logging built and pushed 2026-12-16** (the user will try it in real pull sessions): see "Built so far". **4.5 and a round of follow-ups pushed 2026-12-18** (commit d1ef3f9; see "4.5 follow-ups"): pity cards on the Pulls tab, Stats table, banner type buttons, realistic filler with a confirm-maxed dialog, game rarity colors, import counts pulls, HI3 pull tracking. The user says the overall concept looks right and will carry on fixing things up in a new chat. **Next: the "Next fixes" list and the "Open questions for the user"** (ask them again), then 4.6 real-time screen capture or 4.7 history-file import.
- **HI3 sheet pulls**: `tmp/import/hi3pulls.py` → `tmp/import/gacha-tracker-hi3-pulls-import.json` (71 banners, 239 pulls). Loaded in the preview pane; the user hasn't loaded it in Brave yet (Backups page → add to my data). The other games' sheet pulls are in `gacha-tracker-pulls-import.json`.
- **Pending on the user's side**: which HI3 B-Chip bundles they bought and when (then a second HI3 import spends the ~66,900 unallocated B-Chips); the in-game checks under "For the user to check".
- **Sheet importer and history files** live in the git-ignored `tmp/import/` (see its README). Keep it until the site is mostly finished; it's also realistic test data for the preview pane.
- **Preview pane**: the user likes to check UI tweaks in the Claude app's browser pane (dev server "dev") before pushing. Its data is throwaway test data, separate from Brave.

## Phases

| # | Phase | What it delivers |
|---|---|---|
| 0 | **Setup** ✅ | Vite/React/TS project, git, placeholder pages, this plan. GitHub repo + Pages deploy once `gh` is signed in |
| 1 | **Spend tracker** ✅ (ZZZ, Genshin, Endfield) | Game settings for ZZZ/Genshin/Endfield; quick-add purchase form (item dropdown → price prefilled → channel → paid amount → discount and CAD shown live); multi-item orders; exchange-rate fetching; bank adjustment; purchase history with filter/edit/delete; summary totals by category, channel, patch and month; editable price list; first-time double tracker; monthly card / pass reminders; backup layers 1–5 |
| 2 | **Currency → pulls** ✅ pull bank (Pulls tab: typed-in amounts → limited pulls; Endfield/HI3/Arknights show held + convertible = most possible; Endfield next-banner extras and Bond Quota; HI3 B-Chips counted from purchases). *Later:* forecasting (income, first-time doubles, other Temp HH), screen-scan import; polished version with item icons and a graphic chart of how the currencies convert. User is trying it for real first to see what's missing | Currency stash editor, pulls available, savings history, "can I reach pity by banner X" forecast with income estimates |
| 3 | **HSR, HI3, Arknights settings** | Spend tracking for the remaining games. HSR ✅ (same structure as Genshin/ZZZ). HI3 ✅: real money buys only Crystals (first-time double) and B-Chips (same price packs, different amounts, no double); passes and bundles are bought with B-Chips in game. B-Chip spending is logged (Spend B-Chips). Arknights: barebones WIP ✅ (Monthly Card only; USD list prices converted to CAD; 1 Originite Prime = 180 Orundum, 600 per pull). The full shop comes once the user knows it |
| 4 | **Pull tracking** (design agreed, building) | Steps in "Pull tracker design": 4.1 game rules ✅, 4.2 storage + sheet import ✅, 4.3 Pull history tab ✅, 4.4 live manual logging ✅, 4.5 first stats + pity on the Pulls tab ✅ (not pushed), 4.5 follow-ups incl. HI3 ✅ (not pushed), 4.6 real-time screen capture, 4.7 history-file import (UIGF, official HoYo history), 4.8 Share snapshot |
| 4b | **Share snapshot** ✅ (spend) | Share… on a game's Summary: pick sections, copy a read-only link that carries the numbers after the # (nothing uploaded, no expiry, opens without touching the viewer's data) or save a picture. All-games version on the Overview ✅. *Later:* pull tracker version (phase 4); shorter links if they get near Discord's 2,000-character limit (full ZZZ is ~1,800) |
| 4c | **Delete data** ✅ | Backups & settings: delete everything (type DELETE; restore points included, backup files kept). Each game's Prices & settings: delete that game's purchases, added items and settings (restore point first, so it can be undone) |
| 5 | **Stats dashboard** | Cost per pull / per limited 5★/6★ / per copy, 50/50 win rate, average pity vs. expected and a luck percentile, paid vs. free, spend over time charts, discount savings over time |
| 6 | **Import old data** | Purchases ✅ for ZZZ, Genshin, Endfield, plus estimated history files for HSR (1.0 on, with real 4.x notes and Lootbar/LDShop orders) Genshin (2.4 to Luna I) and HI3 (5.6 on, sized to the lifetime top-up total; B-Chip bundles still to come, see "HI3 history and B-Chips"). All converted from the sheets (one-off script, not in the repo, since it reads personal data) into an "add to my data" file, imported on the Backups page. Purchases from before the sheets' dated discount log get estimated dates (monthly passes one a month and battle passes every 6 weeks back from the first logged one, everything else spread back to launch; Genshin from Luna I) and list price on the in-game channel. Pull history (incl. HI3) comes with phase 4 |
| 7 | **Game themes** | Per-game colors, fonts and layout touches (no official logos/art if public) |
| 8 | **Optional** | Cloud sync (Google Drive app folder or Supabase), budget alerts, public release |

## Open items

### Pull tracker design (agreed 2026-12-16)

**What the user wants.** Log pulls in real time on a second window while pulling: that's the part they enjoy, and fetching the official history afterwards gets forgotten. So:
- **Manual live logging is a first-class option, polished and kept** (many players won't allow screen capture on a site, or fear bans).
- **Real-time screen capture** comes after the log works, as an opt-in extra.
- **History-file import** (UIGF, official HoYo history, paimon.moe) is for other users later. The user's own paimon.moe history is incomplete; their sheets are the record.
- The old sheets' layout (two columns, minimal data) isn't copied: the app filters, hides, searches and jumps instead.

**Banner runs.** A run is one banner as the user pulled on it: game, banner type (character / weapon / standard…), name, start date, featured top-rarity units, featured 4★s, pity and guarantee carried in (filled from the previous run of the same pity group, editable), and the **pull counter** (total counted pulls so far).

**Pulls.** Each logged pull stores its pull number in the run, name, rarity, kind (character / weapon), optional dupe override, and whether it was free (Endfield's free 10-pull: doesn't count toward pity). **Logs can be partial**: pulls not logged (3★s, things not cared about) are gaps between pull numbers, like the sheets. Full logs (capture, import) store every pull and filters decide what shows. Pity is always worked out from pull numbers, never typed per pull.

**Live counter** (the sheets' grey "current pull" box, polished): the run shows the current pull count with **+1** and **+10** buttons. Pressing +10 at 12 sets it to 22 and opens slots 13–22 to fill in what came out; empty slots are unlogged pulls. The count can be typed too.

**Dupe tags, as a chain.** Per item, in order across all runs of the game:
- First copy ever shows **New**. Each later copy is one more than the copy before it (C1, C2…; weapons R2, R3…). Past the max: e.g. **C6+**.
- Click any pull to override: New, a specific level ("C3"), or **Not new, level unknown** (no tag). Later copies follow the override (unknown stays unknown until a level is set).
- Letters, starting level and max live in game settings: Genshin C0–6 / R1–5, HSR E0–6 / S1–5, ZZZ M0–6 / W1–5, Endfield P0–5 (both kinds), Arknights Potential 1–6.

**On-banner vs off-banner** comes from the run's featured units, not marking by hand. A top-rarity pull is a **win** (featured; "guaranteed" if the run started guaranteed or the last one was lost), a **loss** (standard unit), or for Endfield a **loss to a past limited** (still a 50/50 loss, but maybe wanted). Wins are highlighted (bold + accent color), losses marked.

**Filters** (display only, never delete): minimum rarity (3★ hidden by default), a per-game hidden-items list (add from any pull's menu, e.g. Eye of Perception), optionally hide 4★ dupes past max. Always a "show hidden (N)" switch. Search, and jump to a banner.

**Game rules in settings** (per banner type): hard pity, soft pity start, rate-up chance (50/50, 75/25), whether a loss guarantees the next, which banner types share pity, Endfield's 120 spark per banner (doesn't carry) and free pulls, standard pool names (for loss types).

**First stats** (what the sheets track): limited top-rarity units pulled, 50/50 and 75/25 losses and loss rate, total pulls and average pulls per featured unit per banner type, Endfield's guarantees hit and losses to limited. **Current pity and guarantee** per banner type also go to the Pulls tab ("enough for a guaranteed featured unit?"). The rest waits for phase 5.

**Real-time capture (4.6), notes for later.** The AK-scanner starter kit (`references/AK-scanner/`, git-ignored) is Python for Windows, so it can't run in the site. Choices: capture in the browser (`getDisplayMedia`, the user picks the game window) with OCR / image matching in JS, or a small Python helper from the kit that writes a file the site reads. Either way, keep its lessons: one reference frame size, two agreeing reads before saving, check every read against known names, never send input to the game.

**Sample data.** The sheets' pull tabs (ZZZ file; Genshin and HSR tabs in the Genshin file, whose `pull tracker_zzz` is an old copy; Endfield) convert to an "add" file via `tmp/import/`, like purchases. Banner dates, featured units and item rarities come from the fan wikis (downloaded through their data API, since the pages refuse automated fetches). Sheet notations the converter reads: "C2"/"M1"/"P3" levels, "(new)", "C6+", "S?", weapon copies "x5-R3" / "4xR2" / "2-S4" / "#2", "M6 | Anton" (owned before the banner), "Stopping Point" and "76 | 76" (where pulling stopped), "free" (Endfield).

**Built so far (2026-12-16):**
- Extra copies are tracked per item (user feedback 2026-12-16): normally past the max shows "R5+" / "C6+" (a maxed dupe), but for items worth several copies a new copy starts and shows as two tags, "x7" + "R2" (7th copy, at R2). Defaults in game settings (`copyItems`): Genshin's five Favonius weapons, HSR's Dance! Dance! Dance!; nothing for ZZZ or Arknights. The pull editor has a "Keep counting copies past R5" switch per item (`pullCopies` setting).
- Endfield: "lost to limited" only on Chartered Headhunting (`lossToLimited`); weapons are plain 25/75 losses. Standard 6★s from the wiki. Arsenal rules (6★ by 40, featured by 80, not carried) still to confirm with the user.
- Pull history tab: banners newest first (featured 4★s, pulls, starting pity/guarantee, a chip per top-rarity pull with pity and outcome), rows with pull number, rarity color, ▲ for rate-ups, dupe tag, pity and outcome badge. Filters saved per game (`pullFilters`: lowest rarity, hidden names, hide maxed dupes), "show hidden (N)", search (names, banners, tags), jump to banner. Click a pull: set its dupe tag or hide its name.
- **Done in 4.4 (asked 2026-12-16): after a pull session, remind the user to double-check the dupe tags** (constellations, refinements, copies) of what they got. Standard-banner pulls (and other sources: shop, events) aren't logged, so a copy from there since the last limited one makes the worked-out level one too low (e.g. a Favonius Lance from the standard banner). The reminder sits at the end of the session (e.g. "Check C/R levels: anything from the standard banner since?"), and each tag is one click to fix. Logging standard banners too would remove most of the gap.
- **4.4 live logging (built 2026-12-16):**
  - Built-in lists per game in `src/games/pulldata/<game>.ts` (generated by `tmp/import/gamedata.py` from the wiki downloads; public game data): banners (type, dates, featured, featured 4★s), items by kind and rarity, the standard top-rarity pool, and a filler pool. Loaded only on the Pull history tab (4–6 kB gzipped each). A banner listed without an end date runs until the next of its type starts. HI3 and Arknights have none yet.
  - "Start pulling": the banners running today, standard banners, an older banner, or one added by hand (type, featured, date). Picking a banner with a logged run continues it; a new run starts with the pity and guarantee the history leaves.
  - The counter: pity (type the game's number to correct it: before a top-rarity pull in the run it moves the carried-in pity, after one the pull count), next-5★ odds/guarantee, hard pity and spark countdowns, +1 / +10 (Endfield Arsenal: +10 only, `pullsOf`), Endfield's free 10-pull (`freePulls` on the banner type, no pity), Undo of the last batch.
  - Slots for the last batch: click a slot, then a quick pick (featured, featured 4★s, recent 4★s, past limiteds on Endfield, the standard pool) or search all items, or add an unknown name with a rarity. Slots left empty stay unlogged. The session is kept for the browser tab.
  - Done → the check-your-dupe-tags reminder with this session's 4★+ pulls, each one click to fix.
  - Standard banners are logged as one ongoing run each; pulls get a date, and the dupe chain runs in date order so a standard copy lands between the limited runs around it.
  - "Fill unlogged pulls" (saved filter, off by default): made-up lowest-rarity pulls for every counted pull nobody logged, picked by a steady hash of banner + pull number. Display only, never saved, no effect on pity or dupes (for a future "print my pulls" card).
  - Edit a banner run (first day, pull count, carried-in pity, started guaranteed, note) or delete it with its pulls; delete a single pull from its editor.
- Weapon vs character (user's ask 2026-12-16; their sheet colors weapons blue): rarity colors stay true, and the other kind than the banner's (weapons on a character banner, characters on a weapon banner) is muted (faded, normal weight) so it draws less attention. Top rarity is never muted. Off-kind pulls also get a small grey marker after the name: a sword for a weapon on a character banner, a figure for a character on a weapon banner (real icons later). Pulls within a banner list newest first, like the banners themselves (the live slots stay in pull order, like the game's results screen). Same in the history, the live slots and the quick picks.
- Back-filling an older banner (user's ask 2026-12-16): after Done on a session, saving a banner edit or deleting a pull, if later banners of the same pity group no longer start where it ends, a dialog lists them (old → new starting pity/guarantee) and asks "Update them" or "Leave them as they are" (wrong-on-purpose data stays possible). It carries the change forward and stops at the first later banner that already lines up. Pull numbers are per banner, so they never move; only starting pity and guarantee change.
- **4.5 (built 2026-12-16):** Pulls tab: a pity card per banner type (`calc/standing.ts`): current pity (from the run on the banner running now, else where the history leaves off), pulls to hard pity, odds or "the featured one" next, spark countdown, and "featured certain within N pulls" against the pulls held for that banner's bank group (`bankGroup` on the banner type; Endfield's Arsenal → Arsenal pulls): enough ✓ / enough only with converting / N short. Worst case = rest of this pity + a full one on a 50/50, or the spark if sooner (Endfield operators have no guarantee, only the 120 spark; the Arsenal's pity starts fresh each banner). Pull history: a Stats table per banner type (pulls, top-rarity pulls, featured, average pity, pulls per featured, won / lost / loss rate, guaranteed, spark, Endfield's losses to limited vs standard).
- **4.5 follow-ups (asked, built and pushed 2026-12-18):**
  - Pull history flips between banner types with buttons at the top (remembered per game). HI3 instead keeps one list with a checkbox per kind (Battlesuit, Equipment, ELF / AstralOp), since its weapon is pulled with the battlesuit (`view: 'kinds'`).
  - Rarity colors as each game shows them (`rarityColors`; default gold / purple / blue): Endfield 6★ red, 5★ gold, 4★ purple; the lowest rarity is blue, not grey.
  - "Fill unlogged pulls" follows the banner rules (`rates` on each banner type): the second rarity at its base rate and at least one every 10 (a logged one resets the count), featured ones at the rate-up share (50%, 75% on weapon banners). Rates: Genshin 5.1% / 6.0% weapon, HSR 5.1% / 6.6% Light Cone, ZZZ A-rank 9.4% / 15% W-Engine, Endfield 5★ 8% (official), Arsenal 5★ 15% (estimate). Second-rarity filler only uses units known to be maxed (from the history, or confirmed in a dialog that names the game's term: C6, E6, M6, P5, R5); items whose copies are tracked never count. If a featured unit on a banner being filled isn't confirmed, or fewer than 6 maxed units are known, the dialog asks (user's list in `pullMaxed`). Filler follows the display filters (e.g. 4★ and up → only made-up 4★s). A "?" explains it in a sentence.
  - The import question counts pulls and banners too, not only purchases.
  - **HI3 pull tracking**: Battlesuit Supply (featured within 90), Equipment Supply (featured weapon within 60; its stigmata are featured but don't reset the count), AstralOp Supply (within 60), plus part 1's Expansion (100) and ELF Supply (100, unverified) as retired types (no Pity card). No 50/50 anywhere: pity counts to the featured item (`featuredPity`). Ranks: battlesuits S0–S3 (assumed, user to confirm), AstralOps S / SS / SSS, equipment "dupe". Rarity names here are Featured (gold) / Off-rate (purple). The sheet converts with `tmp/import/hi3pulls.py` (71 banners, 239 pulls): wheat cells are featured, purple off-rate (part 1 only; dupes of featured items stay featured); "Card" entries become the battlesuit's full name; dates are estimates (each version's NA date from the HI3 wiki version pages, ~3 weeks later for second-half banners). No built-in HI3 banner list yet, so live logging there uses a hand-entered banner and no filler.
- Not yet: deeper stats (phase 5); the scheduled banner-list job (see Open items). Genshin's weapon banner "featured" means either of the two (the Epitomized Path choice isn't modeled).


### Open questions for the user (from 2026-12-18; ask again)

- **HI3 battlesuit ranks**: the app assumes S0 → S3 (first copy S0, label shown from S1). The sheet's "21 pulls to s2" fits, but the top rank isn't confirmed. Is it S3?
- **HI3 banner dates are estimates**: the sheet has none, so each banner got its version's NA release date (HI3 wiki version pages), or ~3 weeks later for second-half banners (`BLOCKS` in `tmp/import/hi3pulls.py`). Ask whether they want any fixed, or whether they know a source with real supply dates.
- **HI3 ELF Supply (part 1) guarantee**: set to 100, not found anywhere. Only affects old banners.
- **HI3 Equipment Supply in part 1** (Focused Supply): uses part 2's rule (featured weapon within 60); part 1's number wasn't checked.
- **HI3 Expansion Supply (part 1)**: featured battlesuit within 100 (wiki: 100 before 7.3, 90 after); fine, but pity across the 7.3 switch starts fresh in the app.
- **Endfield Arsenal 5★ rate**: 15% per pull is an estimate from a guide (Mobalytics); 6★ ~4% / 25% rate-up there is unverified too. Headhunting rates are official.
- ~~**Endfield 5★ operator list**~~: resolved 2026-12-18. The list (9 names in `gamedata.py`) wasn't the problem: the user never logged non-meta 5★s in Endfield, so the history only proves Chen and Perlica (and a few more) maxed, and the filler used just those. That led to the "always show the maxed-units link" fix below. Still worth a quick "is this the full 5★ list?" when regenerating pulldata.
- **HoYo rates used for filler** (from memory of the official rate pages, not re-checked this session): Genshin 4★ 5.1% character / 6.0% weapon; HSR 5.1% / 6.6% Light Cone; ZZZ A-rank 9.4% / 15% W-Engine; one every 10, featured share 50% (75% weapon banners).

### Next fixes (asked 2026-12-18)

- **"Which are maxed?" dialog: add a Select all button** (per section). Long-time players (especially HSR, ZZZ, Endfield) have every low-rarity unit maxed, and ticking them one by one is too many clicks.
- **HI3 kind selectors**: restyle the Battlesuit / Equipment / ELF / AstralOp checkboxes to look like the other games' banner type buttons (`.seg` in `index.css`), but each button is an on/off switch rather than picking one, for a consistent look.
- **Always offer the maxed-units review next to "Fill unlogged pulls"** (found 2026-12-18): today the "Confirm units (N)" link only shows when a featured unit is unconfirmed or fewer than 6 units are known maxed (`fillerNeeds` / `MIN_FILLER_POOL`). In Endfield the history proved a few 5★s maxed, so no link appeared, and the user assumed every 5★'s potential had been read from their sheet. But they never logged non-meta 5★s, so the filler only cycled Chen and Perlica. Fix: when filling is on, always show a link (e.g. "Maxed units: 4 known · review") that opens the dialog with **every** second-rarity unit of the game. Mark the ones the history proves maxed as already ticked (and say "from your history"), make the user's confirmations editable (untick to remove from `pullMaxed`), and include Select all. The "?" text should also say that only units marked maxed are used. **First use per game**: the first time the user ticks "Fill unlogged pulls" in a game, open the dialog if any unit's status is unknown, even when enough are known to fill. Remember that it was shown (a per-game setting, e.g. `pullMaxedAsked`). After that, open it on its own only when there isn't enough data (an unconfirmed featured unit or too few known maxed, as today); otherwise leave it to the link.

### For the user to check (in game)

- ~~HI3 Monthly Card~~: confirmed $6.79, 330 Crystals up front + 60/day for 30 days + 500 for every 15 days claimed = 3,130 if no day is missed. Built.
- **Genshin Gnostic Chorus (premium BP) price**: CAD $26.99 and JPY ¥2,440 are estimates (the BP is off the store in update week). HSR's premium is ¥2,480, not the usual ¥2,440.
- **HI3 JPY prices** for the Crystal and B-Chip shops. Currently assumed to follow the standard HoYo JPY tiers (¥120 / ¥610 / ¥1,220 / ¥1,840 / ¥2,440 / ¥3,680 / ¥6,100 / ¥12,000), not confirmed.
- ~~HSR CAD prices~~: confirmed by the user: Express Pass $6.99, Nameless Glory $12.99 (¥1,220), Nameless Medal $24.99 (¥2,480).
- **Arknights Monthly Card CAD charge**: currently $4.99 USD converted at the day's rate. Check what the game actually charges in CAD.
- ~~Endfield Protocol Flow Bundle contents~~: confirmed, 10 Temp HH Permits + 1,980 Arsenal Tickets.

### HI3 history and B-Chips (agreed 2026-12-15; app side built, history file made)

**Built 2026-12-15**: Monthly Card 3,130 with a "Missed 15-day bonuses" box; "Spend B-Chips" form (purchases with `paidWith`, no money of their own, priced on the Summary at the average paid per B-Chip; B-Chips spent/left; B-Chips spent on Crystals move into cost per pull); battle passes as B-Chip items; versions 5.5–7.7; data format v3. History file in `tmp/import/hi3.test.ts`.

**Still to do**: what each battle pass gives (changed with Part 2 at least); more B-Chip bundles if needed (weekly and monthly equipment bundles are in), then a second import of the user's estimated bundle purchases (the history file leaves ~66,900 B-Chips unspent for that).

**Original notes:**
- **Monthly Card**: 330 up front + 1,800 daily + 1,000 bonus = 3,130. Each card needs a way to record missed 15-day bonuses (−500 each); the user never misses, other players might.
- **Log what B-Chips are spent on**: real money only buys Crystal packs, B-Chip packs and the Monthly Card. The battle pass and all bundles are bought with B-Chips in game, and that's where most Crystals and items come from. The HI3 page should record both steps.
- **Older HI3 versions** in `versions.ts` (only 7.8+ today). Global dates found in patch news: 5.6 2022-04-07, 5.7 2022-05-19, 5.8 2022-06-30, 5.9 2022-08-11, 6.0 2022-09-15, 6.5 2023-04-06, 7.0 2023-10-26, 7.3 2024-02-29, 7.5 2024-06-06, 7.6 2024-07-25. The rest (5.5, 6.1–6.4, 6.6–6.9, 7.1, 7.2, 7.4, 7.7) still to find; about 6 weeks apart.

**Facts from the user**
- Battle pass tiers (fan guide, unconfirmed): Knight 600 B-Chips, Paladin 1,280. The user buys the top tier ("premium") for its materials; estimate the switch from the lower tier at mid 6.x.
- **Lifetime top-up total** (the "top up X in total" rewards page, never resets): **199,040** Crystals + B-Chips on 2026-12-15 (960 short of No. 12 at 200,000; No. 13 at 250,000). Only the flat amount counts: first-time doubles don't count extra (user is sure), and pack bonus Crystals are assumed not to count either (a $100 B-Chip pack and a $100 Crystal pack count the same). The Monthly Card counts 330 (confirmed); that it matches the $6.79 B-Chip pack makes "flat amount by price" near certain.
- HI3 isn't sold on Lootbar/LDShop: everything was in-game at list price until the user started using the yen top-up center (date unknown; ZZZ's first yen purchase was 2026-03-18).

**Estimate for the import file**
- Started in 5.5 (Palatinus Equinox banner), F2P for a few versions. Monthly Card without a gap and a battle pass every version from **5.6** to now. Monthly has **10 days left on 2026-12-15** (runs out Dec 25).
- **5.x**: catching up on story, few or no Crystal packs; the first double buyout probably not until **6.x**.
- **6.x – 7.2 (end of Part 1)**: doubles bought out every year + 2–5 extra $134.99 Crystal packs a year (competitive Abyss / Nirvana).
- **First year of Part 2 (7.3 on)**: doubles only. **Last year**: no doubles at all. **This year**: 1,320 ($26.99) and 3,300 ($67.99) doubles only, bought around last patch to max a top-up event.
- Whatever's left to reach 199,040 = B-Chip packs. Check later against the user's estimate of bundles bought; if the B-Chip total looks too high, move more to Crystal packs.
- Doubles reset: probably at the anniversary (late March); the history file assumes that. Not confirmed.
- Patches got longer after Part 2 began (not right away): now 8–9 weeks.
- B-Chips on hand are calculated (they can't be earned in game). Weekly equipment bundle (300, 2 Focused cards, 1/week) and monthly one (1,980, 10 cards + 680 Crystals, 1/calendar month) are in the item list; the Spend form warns on going below zero or a repeat within the period, but still saves.

**HoYo timing (from the user, 2026-12-15):** weekly reset is Monday in all HoYo games. Patches land Tuesday evening (user's time), except HI3: Wednesday night, after the Abyss settles. Not used by anything yet; useful for patch boundaries or reminders later.

### Later (agreed, not a priority)

- **Exact CAD charge for Endfield (and other added-tax stores)**: the real CAD charge differs from list + 5% GST by a few cents (Monthly Pass: charged $7.27, formula gives $7.34). Find a consistent formula from real charges so it stays automatic (needed for other currencies/regions if the app goes public).
- **Endfield pull forecasting**: the Pulls tab shows held + what Origeometry could add = most possible, for Headhunting and Arsenal separately (agreed design). Built 2026-12-15: Bond Quota (25 per Chartered HH Permit, separate like Starglitter) and a "Next banner" yes/no list (next banner's 10-pull bundle, HH Dossier = 10 pulls locked to the next banner, the 5 banner pulls in the AIC Quota Exchange, and the 3-day banner login event: 2 / 4 / 5 by days waited, always at least 2), listed under Chartered HH Permit and counted in held pulls with an asterisk. Still to add: other Temp HH permits (sheet assumes 4 login + 5 shop), expected income. Currently the spend summary counts Origeometry as Oroberyl (75 each) and Arsenal Tickets as their own total (cost per Arsenal pull uses 198 tickets).
- **Purchase form's quick "+ New item"** still has a single "gives" line (the item form in Prices & settings has several). Fine for now; mixed bundles are added in settings.

- **Banner bundle names (Endfield)**: the per-banner 10-pull bundle is one item; its name is typed each time (the form suggests the last one). The scheduled job could fill in the current name automatically.
- **First-time double resets**: for now the Summary has a "The game just reset them" button. Could later be detected from news posts by the scheduled job.

- **Scheduled job to update game versions**: a GitHub Action that checks the wikis on a schedule and adds new versions to `src/games/versions.ts` (then redeploys), so it isn't a manual step. Always use **global server** dates: CN runs ahead (HI3 global is about a patch behind CN; Arknights global is roughly half a year behind CN). Arknights has no player-facing version numbers (only internal app builds like 32.6.21); if it gets an automatic patch, it would be the current global event or story episode instead.
- **Scheduled job: new banners** (asked for 2026-12-16): every so often, check whether a new banner is live (or announced) in any game and add it to the pull tracker's banner list (dates, featured units, featured 4★s), so it's ready to pick when users start pulling on it. Sources that work: the fan wikis' data API (see the pull tracker design's sample-data note; Genshin/HSR/ZZZ on fandom, Endfield on wiki.gg).

### Other

- **"?" help tooltips** (if the app goes public): short explanations for game terms such as Endfield's HH Dossier, instead of subtitles (the user prefers no subtitles for things players already know).

- **Date range for the Summary metrics**: per-day spend, currency bought, totals etc. default to the whole purchase history; add presets (e.g. last 30 / 90 days, this year, current patch) and a custom from–to range, to see the recent spending profile.
- **Overview: daily spend across all games combined**: built 2026-12-15 (lifetime spend ÷ days since the earliest start; the user can set their own "first played a gacha" date), plus a current rate: each game's spend in the last 1/3/6/12 months (default 6) ÷ its days played in that window, added up. Still to add: the same date-range choice as the Summary.
- **Overview cards** (built 2026-12-15): money part (spent, share of all spending, per day, currency bought) and, below a dashed line, player help (monthly pass, battle pass for the app's current patch with that patch shown, pulls on hand from the Pulls page). Cost per pull and saved stay on each game's page. HI3's card leads with pulls from Crystals, supply cards under it (`extraIsMain`). A "Show in" dropdown converts the Overview's money (and its Share) to USD/JPY at today's rate; not saved, every visit starts in CAD. The Overview has a Share button: link or picture with the all-games totals and each game's money figures (no passes or pulls on hand). Each game has a "started playing" date; its Summary switches per day between that and the first purchase (default: started playing). The Overview has the same toggle for all games: earliest started-playing date (or the user's own date) vs earliest first purchase. Cards show the battle pass version bought, not the current patch.
- **Overview card ideas for the next overview round** (suggested 2026-12-15, the user wants to revisit them then):
  - Spending this month and this year next to the lifetime total.
  - A small bar chart of spending by month, to spot big months at a glance.
  - Days until the next patch (HoYo patches Tuesday evening, HI3 Wednesday night; see the HI3 section).
  - A reminder when a first-time double has reset and isn't bought yet.
  - B-Chips on hand on the HI3 card.
- **Separate stats page (maybe, later)**: ideas the user liked for a detailed page, not the Overview (2026-12-15):
  - Running-total chart: total spent over time, one line per game (or stacked), each starting when its game did.
  - Games lined up by "days since I started" (cohort view), e.g. first year of HSR vs first year of Genshin.
  - Not wanted: spend per "game-day" (total ÷ sum of each game's days).
- **Overview: hide games with no purchases.**
- **Turn a game off entirely** so it doesn't show in the sidebar (a setting; its data stays).
- **Brainstorm more metrics** now that the app isn't limited like a spreadsheet (for example: spend by weekday or around patch launches, savings rate trend, longest streak of monthly cards, cost per pull by channel, spend vs. pulls per patch).
- **Any home currency (to universalize the app)**: a setting to choose your home currency instead of CAD being fixed. Prices & settings then shows a column for the home currency plus one "other currency" column with a dropdown to view/edit any currency, instead of fixed CAD / JPY / USD columns. Eventually log official prices for every currency each game's shops support. (Money is already integer minor units + currency code, and discounts are measured against the home-currency list price, so this is mostly settings, price data and UI; `HOME_CURRENCY` in `lib/money.ts` is where CAD is fixed today.)
- **Installable app (PWA) with offline support**: planned early on, not built yet.
- **Browser**: the user uses **Brave**. Brave turns off the folder-access feature by default, so automatic folder backups need it switched on (brave://flags, "File System Access API") or use downloaded backups.
- ~~HI3 pull-tracking sheet~~: converted (see 4.5 follow-ups).
- **Live patch** ✅ for HoYo games: version start dates are stored in `src/games/versions.ts` (from the game wikis); the Patch field fills itself from the purchase date. New versions are added to that file by hand as they launch (could be automated later, e.g. a scheduled GitHub Action). Endfield is included; Arknights has no player-facing versions.
- Whether a community data source for store prices or banners is reliable enough to use (investigate in phase 1/4).
