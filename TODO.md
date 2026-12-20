# To-do log

Changes and fixes to make later. The user adds to this whenever they notice something while using the
app, and the list gets worked through in a later work session.

**Adding something:** put a line under "Open" in any wording, even a few words, or tell Claude to add it.

**For agents:**

- When the user mentions something to add, log it here. **Adding an entry is not a request to build it**; build only when they ask.
- Keep what the user asked for intact. Put your own findings and suggestions under a separate "Notes" line, so it stays clear which is which.
- Newest entries go at the bottom of "Open", with the date added.
- When an entry ships, delete it (git keeps the history) and update PLAN.md if it changes something described there.
- Bigger features that need a design discussion go in [PLAN.md](PLAN.md); leave a one-line pointer here if useful.
- This file is public like the rest of the repo: no personal data or spending figures (see "Privacy" in [CLAUDE.md](CLAUDE.md)). Personal notes go in `private/NOTES.md`.

## Open

- **"Which are maxed?" dialog: add a Select all button** (per section). Long-time players (especially HSR, ZZZ, Endfield) have every low-rarity unit maxed, and ticking them one by one is too many clicks. *(added 2026-12-18)*
- **HI3 kind selectors**: restyle the Battlesuit / Equipment / ELF / AstralOp checkboxes to look like the other games' banner type buttons (`.seg` in `index.css`), but each button is an on/off switch rather than picking one, for a consistent look. *(added 2026-12-18)*
- **Always offer the maxed-units review next to "Fill unlogged pulls"** (found 2026-12-18): today the "Confirm units (N)" link only shows when a featured unit is unconfirmed or fewer than 6 units are known maxed (`fillerNeeds` / `MIN_FILLER_POOL`). In Endfield the history proved a few 5★s maxed, so no link appeared and the filler only cycled those few, though most 5★s were never logged. Fix: when filling is on, always show a link (e.g. "Maxed units: 4 known · review") that opens the dialog with **every** second-rarity unit of the game. Mark the ones the history proves maxed as already ticked (and say "from your history"), make the user's confirmations editable (untick to remove from `pullMaxed`), and include Select all. The "?" text should also say that only units marked maxed are used. **First use per game**: the first time the user ticks "Fill unlogged pulls" in a game, open the dialog if any unit's status is unknown, even when enough are known to fill. Remember that it was shown (a per-game setting, e.g. `pullMaxedAsked`). After that, open it on its own only when there isn't enough data (an unconfirmed featured unit or too few known maxed, as today); otherwise leave it to the link. *(added 2026-12-18)*
- **Monthly pass: color the days left as it runs out** *(added 2026-12-19)*. On the Overview and on each game's page, the days left turn yellow at 5 days, orange at 3 days and red at 1 day.
  - Notes: today both places only have one warning state, at 5 days or fewer (`HomePage.tsx` colors the text, `SummaryView.tsx` only the box's left border). Read as 5–4 yellow, 3–2 orange, 1 and "ran out" red. There's no orange color variable yet. Put the thresholds in one shared, tested function.
- **Monthly pass: pop up a notice when it has expired** *(added 2026-12-19)*. When a game's pass hits 0 days, show a notice the next time the user loads the page or brings its tab back into focus, whatever page of the app they're on.
  - Notes: possible; browsers report when a tab becomes visible again (`visibilitychange`, plus window `focus`). The check belongs in `Layout`, so it covers every page but not shared links. "Today" must be recalculated on return, since the tab may have been open overnight. `subscriptionStatus` in `calc/summary.ts` has the expiry date.
  - To confirm with the user when building: show it once per expiry (suggested; remember the dismissed expiry date per game) or on every return until renewed? One notice should list all expired games together. Passes that ran out long ago, for games no longer played, shouldn't all pop up on first use.
- **Split up the biggest component files when next working on them** *(added 2026-12-19)*. `PurchaseForm.tsx` (883 lines, nearly one function) and `PullHistoryView.tsx` (756 lines, several dialogs).
  - Notes: not a project of its own; do it alongside a change there. In `PullHistoryView.tsx`, `PullEditor`, `RunEditor` and `LaterFixes` can move out as they are.
