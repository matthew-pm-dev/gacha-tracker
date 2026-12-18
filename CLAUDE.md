# Gacha Tracker

Static web app for tracking gacha spending (discounts, exchange rates), pull currency and pull results across Genshin Impact, Honkai: Star Rail, Zenless Zone Zero, Honkai Impact 3rd, Arknights and Arknights: Endfield. Hosted on GitHub Pages (https://matthew-pm-dev.github.io/gacha-tracker/). All user data lives in the browser (IndexedDB); there is no server.

**Read [PLAN.md](PLAN.md) first.** It has the goals, decisions made with the user, the data model and the phase list with status. Update the phase status there when a phase or part of one ships.

**Game facts** (banners, rates, versions): check [docs/REFERENCES.md](docs/REFERENCES.md) before searching the web, and add any useful new source to it.

## Commands

```
npm run dev       # dev server (also: .claude/launch.json config "dev", port 5173, for the browser pane)
npm test          # vitest unit tests
npm run lint      # oxlint
npm run build     # tsc -b + vite build into dist/
```

Pushing to `main` runs `.github/workflows/deploy.yml`: lint, test, build, then deploy to Pages. A failing check blocks the deploy.

## Layout

- `src/games/`: per-game settings (`GameConfig`): currencies and their value in the primary currency, store items with CAD list prices, payment channels. `hoyo.ts` holds what the HoYoverse games share. Adding a game should mostly mean adding a settings file and registering it in `games/index.ts`. `versions.ts` lists each game's versions and launch dates; append new versions there as they launch. `pulldata/` holds the built-in banner and item lists for the pull tracker (generated from the wikis, loaded on demand).
- `src/calc/`: pure calculation functions (purchase amounts, splitting a payment across items, summaries, subscription expiry, first-time doubles, channels, patches, pull bank `bank.ts` (incl. next-banner planned pulls), share-link packing `share.ts` (game and Overview snapshots, currency conversion), all-games per day / recent rate `overall.ts`, pull history: pity, 50/50 outcomes, dupe chain, maxed units, filters, stats `pulls.ts`, live logging: banners now, pull counter, quick picks, realistic filler `session.ts`, pity standing for the Pulls tab `standing.ts`, items incl. rebuilding unlisted items `orphanItems`). No React, no database. Each has tests next to it (`*.test.ts`).
- `src/db/`: Dexie schema (`db.ts`), stored types (`types.ts`), typed settings (`settings.ts`), backups/import (replace or add)/restore points/delete data/`adoptOrphanItems` (`backup.ts`).
- `src/lib/`: money, dates, exchange rates (Frankfurter API), ids.
- `src/ui/`: React components. `PurchaseForm.tsx` is the quick-add form; `SpendForm.tsx` records things bought in game with a game currency (HI3 B-Chips, purchases with `paidWith`); `HomePage.tsx` is the Overview (`OverviewSnapshot.tsx` draws its shared version); `SummaryView`, `BankView` (Pulls), `PullHistoryView` (Pull history, with the live logger `PullSession.tsx`, `PullStats.tsx` and the filler's confirm-maxed dialog `FillerConfirm.tsx`; `PityStanding.tsx` is on the Pulls tab), `HistoryView`, `PricesView` are the game page tabs. `SummaryReport.tsx` draws the summary numbers/tables for both the Summary tab and shared links (`SharedPage.tsx`, route `#/shared/<code>`, outside `Layout` so it never touches the viewer's data); `ShareDialog.tsx` makes the link/picture (`ShareWindow` is shared by game and Overview shares).
- `src/index.css`: all styling. Colors are CSS variables in `:root` so per-game themes can override them later. Don't hard-code colors in components.

## Conventions

- **Money is integer minor units plus a currency code** (cents for CAD/USD, yen for JPY). Never store or sum floats. Use `lib/money.ts` (`parseAmount`, `formatMoney`, `convert`, `allocate`).
- **Dates are local `YYYY-MM-DD` strings**, never timestamps (`lib/dates.ts`).
- **Home currency is CAD.** Discount = official CAD list price (tax included) − what was actually paid in CAD.
- **A purchase stores its own list price per line** (`unitPrice`), so later price changes never rewrite old discounts. Editing an old purchase keeps its original price unless the item changes.
- **Game rules belong in game settings, not code.** No game-specific constants in components or calculations.
- **Every calculation gets a unit test**, ideally checked against a real row from the user's old sheets. Wrong spreadsheet formulas are a big part of why this app exists.
- **Changing the stored data format** needs a Dexie version bump with an upgrade step, plus an update to the zod schema and `BACKUP_FORMAT` in `db/backup.ts`, so existing user data and old backup files keep working.
- Keep entry fast: smart defaults, remembered values, as few clicks as possible. That's the top UX priority.

## Repo hygiene

- **The repo is public.** Never commit the user's spreadsheets (`*.ods`), backups, exports or any personal data. `.gitignore` covers the known ones; check `git status` before committing.
- **Temporary files go in `tmp/`** at the project root (git-ignored), not the system temp folder or the session scratchpad. Delete them when no longer needed.
- Commits use the repo-local git identity already set up (GitHub noreply email). Don't change it.
