# Gacha Tracker

Static web app for tracking gacha spending (discounts, exchange rates), pull currency and pull results across Genshin Impact, Honkai: Star Rail, Zenless Zone Zero, Honkai Impact 3rd, Arknights and Arknights: Endfield. Hosted on GitHub Pages (https://matthew-pm-dev.github.io/gacha-tracker/). All user data lives in the browser (IndexedDB); there is no server.

## Where things are written down

Read only what the task needs.

- [PLAN.md](PLAN.md): goals, decisions, status and what's next. Read it first. Its Status section is the only place status is kept; update it when something ships.
- [TODO.md](TODO.md): the running log of fixes and changes to make later. The user adds to it when they notice something but aren't working on the app. Asked to note something for later: write it there and don't build it yet. At the start of a work session, or when asked what's next: offer the open entries. When an entry ships: remove it in the same commit. Don't start other to-do lists.
- [docs/PULL-TRACKER.md](docs/PULL-TRACKER.md): pull tracker design. Read before changing pull history, live logging or pity.
- [docs/EVENTS.md](docs/EVENTS.md): events tab design. Read before changing how events are fetched or sorted.
- [docs/OVERVIEW.md](docs/OVERVIEW.md): how the Overview's views work. Read before adding or changing one.
- [docs/BANNERS.md](docs/BANNERS.md): how banner lists and versions update themselves. Read before changing the lists or their updater.
- [docs/UTILITIES.md](docs/UTILITIES.md): the Utilities tab and its helpers (Arknights recruitment), reading the game's screen. Read before changing or adding one.
- [docs/LOADOUTS.md](docs/LOADOUTS.md): the Loadouts tab: saved artifact and disc builds. Read before changing how they're read, saved or found.
- [docs/LOADOUTS-OTHER-GAMES.md](docs/LOADOUTS-OTHER-GAMES.md): bringing loadouts to another game: what carries over, what doesn't, lessons. Read before adding one.
- [docs/LOADOUTS-ZZZ.md](docs/LOADOUTS-ZZZ.md): ZZZ's loadouts: what's different there, and what's left (the look). Read before working on them, or on what the games share.
- [docs/GAME-LOOKS.md](docs/GAME-LOOKS.md): giving a game's pages their own look: how it's built, lessons from Genshin's, the order that worked. Read before making one for another game or tab.
- [docs/CHARACTER-ART.md](docs/CHARACTER-ART.md): the banner at the top of a character's page: where its art comes from, how it was made, what ZZZ has. Read before changing it or making one for another game.
- [docs/SCREEN-READING.md](docs/SCREEN-READING.md): lessons on reading a game's screen live. Read before building anything that does, like pull autofill.
- [docs/GAME-RULES.md](docs/GAME-RULES.md): how each game's shop and currencies work.
- [docs/FAN-CONTENT.md](docs/FAN-CONTENT.md): what each publisher allows fan sites to use (art, logos, fonts) and the copyright notice it asks for. Read before adding a game, a page outside `Layout`, or a game's logo, font or art.
- [docs/REFERENCES.md](docs/REFERENCES.md): sources for game facts (banners, rates, versions). Check it before searching the web, and add useful new sources.
- `private/NOTES.md` (git-ignored, only on the user's PC): personal details, open questions for the user, import status.

## Privacy: ask before publishing anything about the user

The repo is public, and deleting something later doesn't remove it from the history. **Ask the user before any of these goes into a commit**: file contents, comments, test data and commit messages all count.

- What they spent, when or where; totals, balances, bank charges, purchase patterns, pass expiry dates
- Their account or pull history, and counts or results taken from it
- Where they live, how they buy (regions, VPN, sellers they use), their devices and accounts
- Quotes or summaries of conversations with them, their personal habits or plans
- Anything from `private/`, `references/`, backups or exports

Put it in `private/NOTES.md` instead, or make it generic: "asked for by the user" is fine, why in personal terms isn't. Use made-up numbers in tests; public list prices are fine. When unsure, ask. Read the full diff for this before every commit.

## Commands

```
npm run dev       # dev server (also: .claude/launch.json config "dev", port 5173, for the browser pane)
npm test          # vitest unit tests
npm run lint      # oxlint
npm run build     # tsc -b + vite build into dist/
```

Pushing to `main` runs `.github/workflows/deploy.yml`: lint, test, build, then deploy to Pages. A failing check blocks the deploy. Pushes that only change docs (`*.md`, `docs/`, `.claude/`) don't deploy. `events.yml` checks for new events every day and deploys if there are any.

## Layout

**`src/games/`**: per-game settings (`GameConfig`). Adding a game should mostly mean a settings file registered in `index.ts`, after researching its publisher's fan content rules (see Conventions).
- `<game>.ts`: currencies, store items with CAD list prices, channels, pull rules. `hoyo.ts`: what the HoYo games share
- `versions.ts`: versions and launch dates; the updaters add new ones as they launch
- `tabs.ts`: which tabs a game has, the Overview's views, and their addresses
- `pulldata/`: built-in banner and item lists, loaded on demand (large; don't read whole). The updaters write the JSON; hand fixes are fine, they're kept
- `events/`: the Events tab's saved list per game, written by the events job; don't edit the JSON by hand. `zzz.ts` has rewards typed in by hand
- `recruit/`: Arknights' recruitment rules and operator list; the updater writes the JSON
- `cardart.ts`: the picture behind each game's card on the Overview, in `src/assets/overview/`
- `gear/`: what artifacts can have, for saved builds; the updater writes the lists of sets and characters, also those announced for the next patch. `art.ts`: their pictures, in `src/assets/gear/`. `panels/`: where things are on one game's gear screen, for the reader; a game's panel never uses another game's

**`src/calc/`**: pure calculations, no React or database, tests alongside (`*.test.ts`).
- `purchase.ts`: amounts, splitting a payment · `summary.ts`: totals, pass expiry, first-time doubles
- `items.ts`: price list, rebuilding unlisted items · `channels.ts` · `patches.ts`
- `bank.ts`: pull bank, next-banner pulls · `overall.ts`: all games per day, recent rate
- `share.ts`: packing share links, currency conversion
- `pulls.ts`: pity, 50/50 outcomes, dupe chain, maxed units, filters, stats
- `events.ts`: event status, sections, monthly resets
- `customevents.ts`: the user's own events, their repeats, duplicates of listed ones
- `eventcards.ts`: which events the Overview shows, card order, cards per row
- `recruit.ts`: recruitment tags and guaranteed combos · `recruitscreen.ts`: finding the tags in a picture
- `gear.ts`: artifact stats, checks, comparing · `gearscreen.ts`: cutting their lines out of a picture · `loadouts.ts`: saved builds, order of the characters · `savebuild.ts`: the pieces picked for a new one, or to change one · `setnames.ts`: sets' short names, the suggested name for a build · `customsets.ts`: sets the player adds · `equipping.ts`: the ones found and put on · `teams.ts`: characters grouped into teams · `conflicts.ts`: artifacts shared in a team or just put on someone else · `beta.ts`: what's only on a beta account · `advanced.ts`: what's hidden without "Advanced features"
- `heldart.ts`: when the art behind an Overview card is resized
- `backupstatus.ts`: when the last backup is too old · `importtext.ts`: what the Backups page says about a file
- `entries.ts`: merging a banner's several entries, and taking them apart again
- `names.ts`: titles, weapon owners · `session.ts`: live logging, quick picks, filler · `shown.ts`: which banner types are listed together · `standing.ts`: pity cards · `odds.ts`: chance of a featured unit by number of pulls (Arknights)

**`src/db/`**: `db.ts` (Dexie schema), `loadouts.ts` (saving builds, the characters added), `customsets.ts` (the player's own sets, moving artifacts to another set), `beta.ts` (tagging and deleting beta data, saving teams), `types.ts`, `settings.ts` (typed settings), `migrations.ts`, `backup.ts` (backups, import, restore points, delete).

**`src/lib/`**: money, dates, exchange rates, ids, reloading a page older than the site (`updates.ts`), looking at a shared window (`screen.ts`), a small window on top of other apps (`floating.ts`), reading text from pictures (`ocr.ts`, `pgm.ts`).

**`src/ui/`**: React components.
- `Layout.tsx`: sidebar (bars at the top and bottom on narrow screens) and frame · `TabIcon.tsx`: the sidebar's quick-link icons (placeholders) · `switchGames.ts`: swipes and arrow or A/D keys to the next game · `TabBar.tsx`: a row of tabs that scrolls when it doesn't fit · `PassNotice.tsx`: "pass ran out" notice on every page · `HomePage.tsx`: Overview, with its views · `OverviewEvents.tsx`: its Events view · `EventTip.tsx`: an event's row there, with its tooltip · `CardSizeButton.tsx`: how long its cards get · `CardArt.tsx`: the art behind a card, which holds still when the card gets shorter · `CardGraphics.tsx`: the switch and slider for the art behind the cards · `SortableCards.tsx`: cards that can be dragged into another order (also a character's builds) · `UndoBar.tsx`: undo bar that closes by itself · `SettingsPage.tsx`: Backups & settings
- `LegalNotice.tsx`: the publishers' copyright notices, at the bottom of every page
- `GamePage.tsx` and its tabs: `SummaryView`, `BankView` (Pull savings, with `PityStanding`, or `PullOdds` for Arknights), `PullHistoryView` (Pull tracker), `HistoryView` (Purchases), `PricesView`. Addresses and file names keep the tabs' old names
- `MergeNotice.tsx`: offers, on the Pull tracker, to merge the entries of a banner that's over
- `EventsView.tsx`: the Events tab · `TaskBoxes.tsx`: progress in content with one task a week · `OlderContent.tsx`: panel of content that isn't current but can still be played · `CustomEventForm.tsx`: adds and edits the user's own entries · `DuplicateNotice.tsx`: asks, on every page, whether one is the same as a listed event
- `SharingBar.tsx`: the bar on every page while the screen is shared, with a stop button; says when it stopped
- `Notice.tsx`, `notices.ts`: short messages on any page (`setNotice`), up to three, in the same bar as an undo · `refuse.ts`: shake and message for a click that isn't possible right now · `LeakNote.tsx`: what to share on a Windows that gets slow from sharing a window
- `UtilitiesView.tsx`: the Utilities tab · `RecruitHelper.tsx`, `recruitReader.ts`: its recruitment helper · `ScreenshotButton.tsx`: takes a screenshot as a file or with Ctrl+V, for any helper
- `LoadoutsView.tsx`: the Loadouts tab · `LoadoutsSoon.tsx`: its "under construction" page, for a game with `gearSoon` in its settings (HSR) · `Teams.tsx`: its teams · `BetaMode.tsx`: beta mode's switch and its data · `AdaptiveCharacter.tsx`: the Traveler's elements, and choosing who the player is · `CharacterBuilds.tsx`: one character's page · `SaveBuild.tsx`, `EquipBuild.tsx`, `SwapPiece.tsx`: reading the game (`useGearScreen.ts`, `gearReader.ts`) · `looks/`: a game's own look for its tab ("Genshin's look" in [docs/LOADOUTS.md](docs/LOADOUTS.md)) · `useFit.ts`: makes a part of the page tighter until it fits in the window · the rest is listed in [docs/LOADOUTS.md](docs/LOADOUTS.md)
- `PurchaseForm.tsx`: quick-add · `SpendForm.tsx`: things bought with a game currency
- `PullEditor.tsx`, `RunEditor.tsx`, `LaterFixes.tsx`: the Pull tracker's dialogs
- `PullSession.tsx`: banner picker and live logger · `artBackground.ts`: puts a banner's art behind a card or box, and a game's behind its Overview card · `ChooseRateUps.tsx`: asks which rate-ups the player chose, on banners that let them · `SparkShop.tsx`: logs what was bought in a banner's spark shop · `OutsideUnit.tsx`: logs units that don't come from a banner (recruitment) · `FoldedCards.tsx`: shortens the picker on narrow screens · `PullStats.tsx` · `ShownPicker.tsx`: buttons that show one, several or all banner types · `FillerConfirm.tsx`: confirm-maxed dialog
- `SummaryReport.tsx`, `OverviewSnapshot.tsx`: drawn both in the app and in shares · `ShareDialog.tsx` · `SharedPage.tsx`: shared links, outside `Layout` so it never touches the viewer's data

**`scripts/banners/`**: updater for the banners, items and versions of Genshin, HSR, ZZZ, Endfield and Arknights (`arknights.ts`), run every 4 hours by GitHub (`banners.yml`) or by hand: `node scripts/banners/update.ts`. Rules in [docs/BANNERS.md](docs/BANNERS.md).

**`scripts/hi3/`**: updater for HI3's banners, versions and art, run daily by GitHub (`hi3-banners.yml`) or by hand: `node scripts/hi3/update.ts`. It rewrites the current patch and the next one in `src/games/pulldata/hi3.json`; hand fixes to older patches are kept. Rules: "HI3" in [docs/BANNERS.md](docs/BANNERS.md).

**`scripts/events/`**: updater for the Events tab, run daily by GitHub (`events.yml`) or by hand: `node scripts/events/update.ts`. Rules in [docs/EVENTS.md](docs/EVENTS.md).

**`scripts/recruit/`**: updater for the recruitment helper's operator list, run daily by GitHub (`recruit.yml`) or by hand: `node scripts/recruit/update.ts`. Rules in [docs/UTILITIES.md](docs/UTILITIES.md).

**`scripts/gear/`**: updater for Genshin's artifact sets and ZZZ's disc sets, both games' characters and their pictures, and both games' announced characters for the next patch (`announced.ts`, `hoyolab.ts`), the color of each character's buttons (`color.ts`) and of each Genshin set (`setcolor.ts`), run daily by GitHub (`gear.yml`) or by hand: `node scripts/gear/update.ts`. `frame.ts`: what every game shares · `genshin.ts`, `genshin-parse.ts`: Genshin's wiki · `zzz.ts`, `zzz-parse.ts`: ZZZ's, and the sets the game recommends. Add a game's name to update only that one.

**`scripts/sources/`**: checks daily whether Nanoka (data from the games' files) still works, and opens a GitHub issue after a week without it (`sources.yml`). Another site we come to depend on gets added here.

**`scripts/ui/`**: checks to run in the browser's console after UI changes: `overflow-check.js` (text sticking out of its box) and `align-check.js` (icons, signs and buttons that are off center).

**`scripts/dev/busy.ts`**: checks whether a game or other demanding app is open; `npm test` then runs fewer tests at once. `FULL_TESTS=1` turns that off. Windows only, never on GitHub.

**`scripts/art/`**: downloads official banner art and saves small copies in `src/assets/banners/`, shown by `src/games/bannerart.ts`. New banners of Genshin, HSR, ZZZ, Endfield and Arknights get theirs from the daily banner job. For others, or to pick another picture: `banner-art.json`, then `python scripts/art/banner-art.py`. A banner without art gets a plain card. `overview-art.py` does the Overview's cards, by hand only. `genshin-profiles.py` makes the profile art of Genshin characters that was edited by hand (Danica, Traveler, Ineffa, Escoffier). `genshin-tops.py` adds the tops that the wiki's profile art cuts off (ears, hats, hair), daily for new characters (`gear.yml`). `outlines.py` measures how far everyone's art sticks out, so the link back only moves for who needs it (daily, and by hand after changing a picture). `agent-art.py` makes the art at the top of ZZZ's agent pages and its colors, daily for new agents (`gear.yml`), from the face positions in `agent-art.json`; `findface.py` finds those of new ones; `agent-tiles.py` cuts ZZZ's square portraits closer, daily for new agents ([docs/CHARACTER-ART.md](docs/CHARACTER-ART.md)).

**`src/index.css`**: all styling but a game's own look (`src/ui/looks/`, loaded with the tab it's for: Genshin's Loadouts). Colors are CSS variables in `:root`; don't hard-code them in components.

## Conventions

- **What "4★" means depends on what the user is talking about.** In code, use `cfg.rarities[1]` ("second rarity", `mid`), never a hard-coded 4.
  - *All games, or several at once:* "4★" is shorthand for the rarity one below the top. For Arknights and Endfield, where the top is 6★, that's 5★.
  - *Only Arknights or Endfield:* take star numbers literally. 4★ means 4★.
  - `TODO.md` and the docs follow the same rule. If it's unclear which one applies, ask.
- **Money is integer minor units plus a currency code** (cents for CAD/USD, yen for JPY). Never store or sum floats. Use `lib/money.ts` (`parseAmount`, `formatMoney`, `convert`, `allocate`).
- **Dates are local `YYYY-MM-DD` strings**, never timestamps (`lib/dates.ts`).
- **Home currency is CAD.** Discount = official CAD list price (tax included) − what was actually paid in CAD.
- **A purchase stores its own list price per line** (`unitPrice`), so later price changes never rewrite old discounts. Editing an old purchase keeps its original price unless the item changes.
- **Every page shows the publishers' copyright notices, and a new game needs its publisher's rules researched first.** `Layout` adds them (`LegalNotice.tsx`); a page outside it adds them itself. Before adding any game or other IP: research what its publisher allows and requires, the way [docs/FAN-CONTENT.md](docs/FAN-CONTENT.md) describes, write it down there, put its notice in the game's settings, and follow any other requirements. Tell the user what was found before using its art or logo.
- **Game rules belong in game settings, not code.** No game-specific constants in components or calculations.
- **Every calculation gets a unit test**, with made-up purchases (see Privacy). Wrong spreadsheet formulas are a big part of why this app exists.
- **Changing the stored data format** needs a Dexie version bump with an upgrade step, plus an update to the zod schema and `BACKUP_FORMAT` in `db/backup.ts`, so existing user data and old backup files keep working.
- **New CSS classes get a specific name.** `index.css` applies to the whole app, so two features that style the same name break each other without any warning (Loadouts' `.owners` once shifted the text on the banner cards). Until the file is split up:
  - Start the name with the feature or component: `.loadout-owners`, not `.owners`. No new styles for bare generic words (`slot`, `mark`, `team`, `row`). Search `index.css` and `src/ui` for a name before using it.
  - Only need something different in one place? Style it inside that feature's own box (`.equip-steps .mark`), never the shared class itself. Shared ones (`muted`, `hint`, `primary`, `row`) are there to be used as they are.
  - Don't rename or split up existing styles along the way: that's planned as a job of its own, after the ZZZ loadouts work ([TODO.md](TODO.md)).
- **Changing the size banners are shown at? Check the art's size too.** Saved copies are only as big as the cards need (`SIZE` in `scripts/art/banner-art.py`). Any UI change that shows them larger, smaller or in another shape means revisiting the dimensions and file sizes, then running the script with `--all` (hand-picked ones; delete the others and run the updater again).
- **Text must never stick out of its box: it wraps instead.** In cards and other narrow boxes, keep short pieces together with the `unit` class (`index.css`), not `white-space: nowrap`. Nowrap is only for places that cut off with "…" or scroll. After layout changes, run the check over every page and width: `scripts/ui/overflow-check.js` (how is in the file).
- **Icons and tags beside text: check that they don't sit too low.** `vertical-align: middle` centers on the small letters, so with this site's font an icon dips below the line. It should be centered on the capitals and not go below the baseline. **Every change that adds or edits a button, icon, sign or tag gets checked with `scripts/ui/align-check.js` before it's done** (how is in the file), up and down and sideways: this has gone wrong many times and is hard to see on a normal screenshot. Signs like + and ← beside words get the `text-sign` class. The same for small tags like "Beta": on the same baseline they hang low, so raise them (`.beta-tag`).
- **Clean up, and go easy on memory.** People keep this tab open next to a game, so it must not slow down their computer. Within reason: don't complicate code to save a few KB. For every new feature:
  - Whatever is started also gets stopped: timers, listeners, workers, streams and screen sharing, sounds, `createObjectURL`, `ImageBitmap` and `VideoFrame`, requests. When it's done, when leaving the page, and also when it's cancelled, fails halfway or is started twice.
  - Load large things (lists, pictures, libraries) only when needed. Anything that grows while the tab is open needs a limit.
  - Do nothing in the background unless the feature needs it: no quick timers or redraws while nothing changes.
  - Before shipping something that runs continuously, starts workers or handles pictures or video: start and stop it many times and check that nothing is left, with a test where possible (examples: `screen.test.ts`, `gearReader.test.ts`). Things left behind outside the browser, in Windows, count too: see [docs/SCREEN-READING.md](docs/SCREEN-READING.md).
- Keep entry fast: smart defaults, remembered values, as few clicks as possible. That's the top UX priority.
- **Hidden shortcuts for power users.** The visible UI comes first: modern, accessible, and complete by touch, mouse or keyboard alone. On top of that, for every new or changed feature, consider whether a faster way makes sense, and recommend it to the user when planning or finishing.
  - Pick what people would try by themselves because other apps work that way: Ctrl+click (Cmd on a Mac) to add to a selection, Shift+click for a range, Enter, Escape, arrow keys, a single letter. Only where it saves real effort; most features need none.
  - Never the only way to do something, and it doesn't take over what the browser, a screen reader or typing in a field already uses.
  - It doesn't need explaining in the app: no hints or tooltips. Do write it in a code comment and the feature's doc, so it isn't removed by accident.
  - Examples: Ctrl+click on the Pull tracker's banner types (`ShownPicker.tsx`), N for a new purchase on the Summary and Purchases tabs (`GamePage.tsx`), arrows or A/D for the next game (`switchGames.ts`).

## Repo hygiene

- **Never commit spreadsheets, backups or exports.** `.gitignore` covers the known ones; check `git status` before committing.
- **Temporary files go in `tmp/`** at the project root (git-ignored), not the system temp folder or the session scratchpad. Delete them when no longer needed. Personal files worth keeping go in `private/`.
- Commits use the repo-local git identity already set up (GitHub noreply email). Don't change it.
