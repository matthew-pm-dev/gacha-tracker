# Gacha Tracker: project plan

A web app that replaces hand-maintained spreadsheets for tracking gacha spending, pull currency and pull results across several games. Hosted on GitHub Pages; all data stays in the user's own browser.

This file is the goals, decisions, status and what's agreed for later. Keep it short: design details go in `docs/`, fixes in [TODO.md](TODO.md), anything personal in `private/NOTES.md` (git-ignored).

## Status (the only place it's kept)

- **Done, live and in daily use:** spend tracking for all six games (Arknights' shop is only the Monthly Card), pull bank (Pull savings tab), Overview (Spending and Events views, cards in any order), monthly pass warnings, sharing, backups, delete data.
- **Automatic updates:** events and banners (art included) for all games, and versions for all but Arknights, which has none, every day on GitHub.
- **Main story:** each patch's story quest is on top of the Events tabs and the Overview's cards (built 2026-12-26).
- **Overview event cards:** named sections, and sections only fold when a card is full (built 2026-12-26). "New" tag for a day on content that started over, if its rounds are longer than a week (built 2026-12-28).
- **Overview card art:** one picture per game behind its card, the same in both views (built 2026-12-28).
- **Events tab:** own entries (repeating, part of a listed event, merged with duplicates) and pins are live since 2026-12-26. Rules, and the Overview's adjustable card size: [docs/EVENTS.md](docs/EVENTS.md).
- **Utilities tab:** Arknights has one, with a recruitment helper that reads the tags off the game's window ([docs/UTILITIES.md](docs/UTILITIES.md)). Its operator list updates itself daily.
- **Loadouts tab (Genshin):** artifact builds per character, saved by reading the screen, and found again when equipping ([docs/LOADOUTS.md](docs/LOADOUTS.md)). Live since 2026-12-27, being tried out. Builds can be dragged into order, with their good substats added up, and an overlay on top of the game shows what to do, characters can be grouped into teams, and the Traveler has builds per element (built 2026-12-29). Builds can be attached to a team, and the app shows which artifacts are shared there or were just put on someone else (built 2026-12-30, live 2026-12-31). Characters HoYoverse announced for the next patch can be shown too (built 2026-12-29). Players can add artifact sets the app doesn't have, behind "Advanced features", and keep a beta account's artifacts, builds and teams apart with beta mode (built 2026-12-29, teams 2026-12-30). A character's page has their namecard and profile art at the top, with buttons in a matching color (built 2026-12-29).
- **Genshin's own look for its Loadouts tab** (built 2027-01-02): the first page that looks like its game. How it works and why: "Genshin's look" in [docs/LOADOUTS.md](docs/LOADOUTS.md). Other games and tabs come later: [docs/GAME-LOOKS.md](docs/GAME-LOOKS.md).
- **Character banners in Loadouts:** Genshin's are as large as ZZZ's, with whole hats, ears and hair sticking out beside the team's cards (built 2027-01-02). Rules, and the other layouts tried: [docs/CHARACTER-ART.md](docs/CHARACTER-ART.md).
- **Loadouts tab (ZZZ):** the same for Drive Discs ([docs/LOADOUTS-ZZZ.md](docs/LOADOUTS-ZZZ.md)). Live since 2027-01-01, with teams, custom sets, beta mode, filters by role and attribute, art at the top of each agent's page, agents the game improved sorted along with the new ones, and the ones HoYoverse announced for the next patch.
- **Loadouts tab (HSR):** an "under construction" page until it's built (2027-01-01).
- **Sharing bar:** a blue bar on every page while the screen is shared, with a stop button, and a dot on the browser tab's icon (built 2026-12-28).
- **Phase 4, pull tracking:** built and live through step 4.5 (history, live logging, pity cards, first stats, realistic filler, HI3 pulls). Being tried out in real pull sessions.
- **Arknights pull tracker:** all its banner kinds, their guarantees, chances per kind of banner on Pull savings, spark shop purchases, and 6★s from recruitment (built 2026-12-27).
- **Switching between banners that share pity:** each stretch of pulls is its own entry, in all games, which can be shown as one at any time (built 2026-12-28).
- **Banners with their own pity:** ZZZ's Rescreening and HSR's Fate collab have their own pulls, pity and cards (built 2026-12-30).
- **Next:** the entries in [TODO.md](TODO.md) (HSR's loadouts; for Genshin's, "Where to pick up" at its top), then 4.6 (real-time screen capture) or 4.7 (history-file import).

## Goals

1. **Fast, low-friction entry.** If logging a purchase takes more than a few seconds, it gets put off and forgotten. Dropdowns, smart defaults, remembered prices.
2. **Every calculation automated and correct.** Discounts, currency conversion, totals, pulls available, pity. Unit tests on all of the maths.
3. **Data never gets lost.** Local storage plus layered backups.
4. **One page per game**, each with its own rules: Zenless Zone Zero, Genshin Impact, Honkai: Star Rail, Honkai Impact 3rd, Arknights: Endfield, Arknights.
5. **Generic UI first, per-game themes later.** Styling uses CSS variables, so a theme is mostly a token swap.
6. **Shareable later.** Nothing personal in the repo; anyone can use the hosted app with their own local data.

## Decisions made

| Topic | Decision |
|---|---|
| Hosting | GitHub Pages (public repo, static site, no server). Hash routing (`/#/game/zzz`) so reloads work |
| Stack | Vite, React, TypeScript, Dexie (IndexedDB), Zod (checks imports and backups), Vitest |
| Storage | Device-local, no cloud sync for now. All reads and writes go through `src/db/`, so sync could be added later |
| Home currency | CAD. Other payment currencies per channel |
| Tax | Per game and channel. Endfield adds sales tax on top; HoYo prices and JPY prices include it |
| Exchange rates | Frankfurter (European Central Bank rates), fetched for the purchase date and cached. Optional per-entry bank charge |
| Prices | Built-in, editable price list per game |
| One payment, several items | Split across them by list price |
| Gifts and free promos | Gift: currency counts, spend doesn't. Free promo: a 100% discount |
| Official art and logos | Only as far as each publisher's fan content rules go, with its copyright notice on every page. Researched before a new game is added: [docs/FAN-CONTENT.md](docs/FAN-CONTENT.md) |
| Pull tracking | Logging live while pulling is the point; history-file import is a later extra |

**Backup layers:** (1) persistent storage request, (2) automatic dated backups to a folder (File System Access API; Brave has it off by default, under brave://flags), (3) manual export/import with a "last backup" warning (yellow after 7 days, red after 30 until dismissed), (4) restore points before risky actions, (5) versioned data format with upgrade steps.

## Phases

| # | Phase | Status |
|---|---|---|
| 0 | Setup | ✅ |
| 1 | Spend tracker | ✅ |
| 2 | Currency → pulls (pull bank) | ✅ Later: forecasting with income estimates, savings history, screen-scan import, polished version with icons |
| 3 | HSR, HI3, Arknights spending | ✅ Arknights' full shop comes once it's known |
| 4 | Pull tracking ([design](docs/PULL-TRACKER.md)) | 4.1 game rules ✅, 4.2 storage ✅, 4.3 history tab ✅, 4.4 live logging ✅, 4.5 pity and first stats ✅, 4.6 real-time screen capture, 4.7 history-file import, 4.8 share snapshot |
| 4b | Share snapshot (spend) | ✅ Game and Overview. Links carry the numbers after the #, nothing uploaded. Later: shorter links if near Discord's 2,000 characters |
| 4c | Delete data | ✅ |
| 5 | Stats dashboard | Cost per pull / limited unit / copy, 50/50 win rate, pity vs. expected and a luck percentile, paid vs. free, charts of spend and savings over time |
| 6 | Import old data | ✅ One-off scripts, not in the repo |
| 7 | Game themes | Colors, fonts, layout touches, and official art, logos, icons and portraits (allowed since 2026-12-24). Started: banner art behind the cards of the banner picker and behind the live logger, and one picture per game behind the Overview's cards. The sidebar's quick-link icons are placeholders (`src/ui/TabIcon.tsx`), to be replaced with each game's own. Art sources: [docs/REFERENCES.md](docs/REFERENCES.md) |
| 8 | Optional | Cloud sync, budget alerts, public release |

## Later (agreed, not a priority)

**Spending**
- Exact CAD charge for added-tax stores: the real charge differs from list + tax by a few cents. Find a formula that matches.
- First-time double resets detected automatically (today: a "The game just reset them" button).
- Any home currency: a setting instead of fixed CAD, with price columns for the home currency plus one chosen other. `HOME_CURRENCY` in `lib/money.ts` is where CAD is fixed.
- Date range for the Summary (last 30/90 days, this year, current patch, custom), and the same on the Overview.
- The purchase form's quick "+ New item" has one "gives" line; the form in Prices & settings has several.

**Pulls**
- Endfield forecasting: other Temp HH permits, expected income.

**Overview and stats**
- Card ideas: spending this month and year, a small spending-by-month chart, days until the next patch, a reminder when a first-time double has reset, B-Chips on hand for HI3.
- Hide games with no purchases; turn a game off entirely (data stays).
- Separate stats page: running total per game over time; games lined up by days since started. Not wanted: spend per "game-day".
- More metrics to brainstorm: spend around patch launches, savings trend, cost per pull by channel, spend vs. pulls per patch.

**Events and end game** (asked for 2026-12-24; the Events tabs of all six games are built, with a daily job: [docs/EVENTS.md](docs/EVENTS.md). The rest needs a design discussion first)
- The Overview's Events view is built (rules: "On the Overview" in [docs/EVENTS.md](docs/EVENTS.md)). Card size and pins are built. Once its design has settled: more settings for what it shows (which sections, how early), and always ignoring from the cards. Left out of own entries so far: a start date for something that hasn't begun, a link, adding one from the Overview, and one entry for several games. More views can be added to the switcher.
- App-wide choice of which games to show, before adding more games. The default card order may need another look then too.
- If that works out, a more detailed events tracker on each game's page: set reminders, and so on. (Marking events done or ignored, for good too, is built.)

**Automation**
- Nice to have for now; until then, updates are done on request.
- HI3's versions and banners have their own daily updater (`scripts/hi3/`): "HI3" in [docs/BANNERS.md](docs/BANNERS.md).
- Goal (decided 2026-12-24): fully automatic on a GitHub schedule, falling back only where GitHub can't fetch something. Researched sources and decisions: the auto-updates entry in [TODO.md](TODO.md).
- Scheduled job for new game versions (`src/games/versions.ts`). Always use **global server** dates, America where servers differ. Arknights has no player-facing versions.
- Scheduled job for new banners, so they're ready to pick when they start. Sources: [docs/REFERENCES.md](docs/REFERENCES.md). It could also fill in Endfield's bundle names.

**Utilities**
- Results on top of the game, for people with one screen or on a phone. Only once the core works well.
- How to organize the tab once a game has several utilities.

**Character building** (a long-term idea to consider, 2026-12-31; needs a design discussion first)
- A farming planner for every game where characters have to be built or farmed for ahead of time. Far more automated and user friendly than the generic ones every game has.
- It reads what's in the player's inventory from the shared screen, instead of having them type it in.
- Preset investment levels, so adding a new character to farm for is typically one click.
- The goal: add the character with one click, flash the inventory with screen sharing, done.
- Notes: to find out per game: a source for what each character costs to build, early enough to farm ahead for the next patch, and how well item counts can be read while scrolling through the inventory. To decide: the presets for each game, and which game goes first. The screen reading so far: [docs/SCREEN-READING.md](docs/SCREEN-READING.md).

**App**
- Installable app (PWA) with offline support.
- "?" help tooltips for game terms if the app goes public (no subtitles for things players already know).
