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

- **HI3 kind selectors**: restyle the Battlesuit / Equipment / ELF / AstralOp checkboxes to look like the other games' banner type buttons (`.seg` in `index.css`), but each button is an on/off switch rather than picking one, for a consistent look. *(added 2026-12-18)*
- **Monthly pass: color the days left as it runs out** *(added 2026-12-19)*. On the Overview and on each game's page, the days left turn yellow at 5 days, orange at 3 days and red at 1 day.
  - Notes: today both places only have one warning state, at 5 days or fewer (`HomePage.tsx` colors the text, `SummaryView.tsx` only the box's left border). Read as 5–4 yellow, 3–2 orange, 1 and "ran out" red. There's no orange color variable yet. Put the thresholds in one shared, tested function.
- **Monthly pass: pop up a notice when it has expired** *(added 2026-12-19)*. When a game's pass hits 0 days, show a notice the next time the user loads the page or brings its tab back into focus, whatever page of the app they're on.
  - Notes: possible; browsers report when a tab becomes visible again (`visibilitychange`, plus window `focus`). The check belongs in `Layout`, so it covers every page but not shared links. "Today" must be recalculated on return, since the tab may have been open overnight. `subscriptionStatus` in `calc/summary.ts` has the expiry date.
  - To confirm with the user when building: show it once per expiry (suggested; remember the dismissed expiry date per game) or on every return until renewed? One notice should list all expired games together. Passes that ran out long ago, for games no longer played, shouldn't all pop up on first use.
- **Split up `PurchaseForm.tsx` when next working on it** *(added 2026-12-19)*. 883 lines, nearly one function. (`PullHistoryView.tsx` is done.)
  - Notes: not a project of its own; do it alongside a change there.
- **Weapon banners: say whose weapons they are; title before Anastasya's name** *(added 2026-12-20)*. Most players don't know weapon names by heart, so put a subtitle on the weapon banner naming the character each featured weapon belongs to. Example: "Silverdawn & Torrents of Spring" should note they're Tsaritsa Anastasya's and Danica's weapons. Do the same for the other games' weapon banners (Light Cones, W-Engines). On the character banner too, show "Tsaritsa Anastasya", not just "Anastasya".
  - How to match them (the user's idea): weapon banners run alongside the character they're for, so match by banner dates. Where two run at once, reruns rule out the known pairs, and the never-before-seen weapon goes with the new character.
  - Tried 2026-12-20 on the built-in banners, keeping only characters who were there every time the weapon ran, then crossing off pairs already found: HSR 54 of 54 matched, ZZZ 43 of 45, Genshin 47 of 53. The leftovers are pairs that have only ever run together: in Genshin Silverdawn / Torrents of Spring, Beyond the Chrysalis / Hymn of the Maelstrom and Tulaytullah's Remembrance / Jadefall's Splendor; in ZZZ Dragonfire Mirage / Iridescent Starsong.
  - Split those by weapon type: the character's and the weapon's wiki infoboxes both list it (Anastasya and Silverdawn: Bow; Danica and Torrents of Spring: Claymore). If the types are the same too, look it up, or show nothing until it's known.
  - Notes: work it out in `private/import/gamedata.py` and store the pairs in `pulldata`, with room for corrections by hand. Have the user glance over the finished list, since a character can have two (Venti gets both Elegy for the End and The Daybreak Chronicles). Show owners in the history, the live logger's banner picker and the pity card. The title is a display name only; the stored name stays "Anastasya", because dupe levels and wins match on it.
  - To confirm with the user when building: any other characters who should show a title?
- **Genshin weapon banner: use its real rules (Epitomized Path)** *(added 2026-12-20)*. It's more than a 75/25. Let the user say which weapon they've charted a course for, and change or cancel it partway through a banner. Make the "Won 75/25" type tags say what really happened: got a standard weapon, got a limited one without a Fate Point, or got the charted one for certain.
  - Rules, confirmed on the wiki 2026-12-20 (`Weapon Event Wish`):
    - A 5★ is one of the two limited weapons 75% of the time, split evenly between them (the even split is from community data).
    - With a course charted, any 5★ that isn't the charted weapon (standard or the other limited one) gives 1 Fate Point, and then the next 5★ is the charted weapon for certain.
    - Getting the charted weapon, changing or cancelling the course, or the banner ending all reset Fate Points to 0. With no course charted, none are earned.
    - Separately, after a standard weapon the next 5★ is certain to be a limited one. This does carry over to the next banner. So after losing to a standard and then cancelling or re-charting, or on the next banner, it's a sure limited weapon with a 50/50 between the two.
  - Older banners, confirmed on the wiki 2026-12-20 (its change history, and the page as it was in April 2024): version 5.0 (banners from 2024-08-28) cut the Fate Points needed from 2 to 1, and nothing else changed. Before that the charted weapon was certain only on the third 5★: it took two 5★s that weren't it. The 75/25, the limited-after-a-standard guarantee and its carry-over, and the resets were the same. So a standard first still made the second a sure limited weapon, 50/50 between the two. Epitomized Path itself came in version 2.0; before that there was none. Use the rule for the banner's start date.
  - Notes: today it's a plain `rateUp: 0.75, guarantee: true` (`hoyo.ts`), either weapon counts as the win, and `startGuaranteed` is already the carry-over rule. Make it a setting on the banner type, for Genshin's weapon banner only. The course can change mid-banner, so store it with the pull number it applies from; that's a stored data format change (see CLAUDE.md). Banners with no course recorded must keep working and shouldn't guess. Also affects the pity card ("featured certain within N" should mean the charted weapon), Stats, and the starting-guarantee fixes.
- **New 4★s: add them to the filler's pool and ask about them again** *(added 2026-12-20, not urgent)*. When a banner brings a brand-new 4★, the app should pick it up, and the maxed-units link next to "Fill unlogged pulls" should draw attention again until that 4★ is maxed.
  - Notes: today new banners and 4★s only arrive when the built-in lists are regenerated by hand (`private/import/gamedata.py`: `items`, and `midPool` from the banner after its debut), so this needs either a routine for that or the scheduled banner job mentioned in the generated files. The link is always there now, but nothing marks a new unit: a featured 4★ the user hasn't answered about just sits unticked in the dialog, and "(more needed)" only shows when fewer than 6 maxed ones are known. Leaving a unit unticked counts as an answer, so "new since the user last saved the dialog" has to be remembered (e.g. the names shown then). Once the history knows its level it's no longer asked about, and at the highest level it counts as maxed by itself.
