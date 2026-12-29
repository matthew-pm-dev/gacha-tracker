# Artifact builds: design

Saves which artifacts a character wears, and finds them again among hundreds. Genshin first; made so other games with
similar gear mostly need their own rules. On Genshin's Loadouts tab. Read [SCREEN-READING.md](SCREEN-READING.md) first.

## Rules it has to keep

It only looks. Browser screen sharing, everything read on the device. No game memory, files or servers, no simulated clicks
or keys, no automatic equipping. The always-on-top window is fine, drawing inside the game not.
Genshin's terms (May 2026, searched by keyword) say nothing about reading the screen, but leave HoYoverse free to decide what counts as unfair.
Check the terms of each game before adding it.

## How it's used

- **One screen for everything:** a character's artifacts, on the screen for switching them, one piece at a time.
- **Saving:** the worn piece is always first and selected, also with a set filter on. The player goes through the five slots; a beep means go on.
- **Equipping:** the app shows what to filter for, large, with the set's icon. The player clicks one piece after another: a beep means next, another
  sound means this one. The slot is read off the screen, so any order works.
- **Never suggest a slot to start with** ("Open any slot"). In the game, the artifacts float around the character, and players click whichever is in front; the others
  have to be turned to the front first. Only the last one left is named, and single pieces of other sets, which need another filter (`slotsLeft`).
  - 4+1: filter for the big set. 2+2: filter for both at once, and each slot says which set to look for. Changing the filter takes longer than a few more pieces.
  - Off pieces come last, with their own icon: turn the filter off and click only pieces that look like it (usually faster), or filter for the set.
- A filter for the main stat isn't suggested: the game sorts good ones to the top. The list of slots does show the main stat of the sands, goblet and circlet,
  for players who want to filter further anyway. Keep it there as information, away from "Start by filtering for".
- **Overlay** (`src/lib/floating.ts`, `FloatSlots`): a small window over the game with the message and all slots, for playing on one monitor. Works with the
  game in borderless (tried 2026-12-29); true fullscreen isn't supported. Nothing to click in it: that would take the player out of the game. It stays from one
  build to the next.
  - **"Use overlay"** is a switch next to the share button, saved per game (`useOverlay`). On: the overlay comes and goes with the sharing, or opens at once when it's
    switched on while sharing. Closed with its own X, or when the browser didn't open it: a "Reopen overlay" button until the sharing ends.
    Browsers want a click for it, and picking what to share counts as one.
  - **The room is for the slots.** Everything scales with the window, all in the CSS. Large enough, a slot shows what the page does (while saving, its substats too);
    smaller, only its icon, short name and main stat icon. Text is only what the title and the slots don't say already (`short` on a message).
  - The only instruction is the line at the bottom: don't cover the stats or the Equip button. Covering the list of artifacts is fine for the app. The line turns into a warning while no artifact is in view (`nothing`),
    because a covered panel can't be told from another screen.
  - The browser decides where it opens and what its title bar says; pages can only choose the size. First at the bottom right of the monitor the browser is on, after that
    where the player left it, until the browser tab is closed. Always ask for the same size, or it forgets. Finding the game's monitor wouldn't help.
- **Whose piece it is:** the button under the panel says "Remove" only on what the character on screen wears ("Switch" on anything else, or
  "Equip" when the slot is empty). The name at the bottom is only whoever wears the piece: the game never shows whose screen it is.
- **Never ask or refuse because of who wears a piece.** Collecting pieces for a second build without putting them on is normal. Whatever is clicked goes into its
  slot, the last one clicked counts, and there's only a small "Worn by …". Warnings must not get in the way.
- Only fully leveled pieces: 5★ +20 and 4★ +16. No weapons.
- A rerolled piece is another piece. When one can't be found, the player swaps that slot of the build.
- Pieces are kept once and shared between builds. Replacing one offers to change the other builds that have it.

## The tab

- **Level of detail:** a general philosophy, not a rule. Stay near what the game itself shows; optimizers go far beyond that (how good each roll was, for example).
  Totals and a character's attributes are fine.
- **Characters:** the ones the player added, plus everyone with builds. Search, filter by element (with counts), sort. "Add character" lists all others, newest first,
  and opens the page of the one picked. The Traveler is one entry, without an element.
- **Order:** favorites (the star on a portrait) first, then the newest, where a buffed character counts from the day of the buff: those are the ones played
  most. The updater finds buffs on the wiki: the game gives older characters an extra talent for them (Hexerei, Stellar-Conduct), listed under "Additional Talents" with
  their version. Not for the Traveler, who gets one all the time. Buffs of another kind go in `buffs` in `genshin.ts`, by hand.
- **Removing a character** with builds asks first, and makes a restore point.
- **A character's page** has its own address. Each build is a box with its five pieces: icon, main stat, substats with stat icons. CRIT DMG has the CRIT
  icon with a ring, because the game uses one icon for both. Buttons have words, not only icons.
- **Mouse over a piece** for a card like the game's, with the builds of all characters that use it. On touch screens, tapping a piece opens the swap screen, which shows the same card.
- **Recommended substats** are gold. The game's own choice: it puts a lighter bar behind them, for the character on screen. The app remembers it per character while
  saving, swapping or equipping (`recommendedLines`, `learnRecommended`), so it fills in with use. Only when it's sure whose screen is open: the last worn piece was theirs.
  When equipping, the match being put on counts as that.
- **Rolls** are the number in brackets, the first one included. Worked out from the values when shown, never saved (`rollSplit`): of made-up pieces, 99.3% came out right.
  A few values can come from two numbers of rolls; then it's the likelier one.
- **Good substats:** a line under each build adds up the gold ones, with their rolls (`substatTotals`). It starts with all those rolls
  together, because that's how players describe a build ("34 substats"). Main stats aren't in it. No line until the app has seen which ones are gold;
  the hint at the bottom of the page says when that happens.
- **Order of the builds:** dragged by the dots or any empty part of the box (`SortableCards`, as on the Overview); on touch screens only by the dots, which also take the arrow keys.
  New and duplicated builds come last. Kept as `order` on the build, and it doesn't count as a change to it. Up and down buttons are the alternative if dragging doesn't feel right.
- **Swapping:** clicking a piece (or an empty slot) changes only that one, for a piece read off the game or one from another build. Old and new are side by side
  before anything changes.
- **Picking a saved piece** when swapping is a folded list, by set and main stat. It isn't advice, and shouldn't look like it (see "Later").
- **Duplicate** asks for the name first, filled in as "Main (1)" and selected. Cancelling makes no duplicate.
- **Names:** the character comes from the page, not from the screen. The name on screen is only compared, for the "Worn by …" note. The Traveler
  and the Wanderer have the player's own name (`ownNames`), so the first name read is taken. Builds saved under a name with a wrong letter are shown under the right one (`characterFor`).
- **Sharing** goes on while moving between characters and builds, and stops when leaving the tab. Its button is in the header, for starting and stopping; the bar on top of the page can stop it too ([SCREEN-READING.md](SCREEN-READING.md)).

## Files

- `src/ui/LoadoutsView.tsx`: the tab, the characters and adding one · `CharacterBuilds.tsx`: a character's page · `RemoveCharacter.tsx`
- `SaveBuild.tsx`, `EquipBuild.tsx`, `SwapPiece.tsx`: the three things that read the game · `GearStatus.tsx`: their big box
- `GearPieces.tsx`: pieces and their card · `CharacterTiles.tsx`: portraits and filters · `gearText.ts`: what they share
- `useGearScreen.ts`: the shared window and the small one on top · `gearReader.ts`: the loop that reads it
- `src/calc/gearscreen.ts`: finds the lines on the panel · `src/calc/gear.ts`: turns text into stats, checks and compares · `src/calc/equipping.ts`: what was found and put on
- `src/calc/loadouts.ts`, `src/db/loadouts.ts`: builds · `src/lib/sounds.ts`: the beeps
- `src/games/gear/genshin.ts`: slots, stats, roll values · `genshin-sets.json`, `genshin-characters.json`: by `scripts/gear/update.ts` (daily, `gear.yml`)
- `src/assets/gear/genshin/`: portraits, pieces and icons, by the same updater; `art.ts` finds them by name. About 5 MB, each loaded only when shown

## Reading

- **Lines** are placed from the row of stars, because names take one to four lines. The stars must be separate: a glow of the same color once passed for them.
- **Things drifting by** are bright and the text stays, so the darkest of several pictures at every point leaves only the text (`keepDarkest`).
- **Another piece** is noticed by text going dark (`textReplaced`). Something drifting over it only makes it brighter. The panel changes within one frame.
- **Miss:** two lines that differ are enough at once. One differing line is read again first. **Match:** all four.
- **After a match** it keeps watching. The button turning to "Remove" means it was put on. Another piece in the same slot before that means
  the player went past it, and the app says so until they're back.
- **Going to another slot without putting it on:** the slot goes back to "not equipped" (`src/calc/equipping.ts`). Nothing is said before that, and nothing at all when it was
  put on. The button is kept from the newest picture and read once the piece is gone (`lastLook`), so equipping and moving on quickly is seen too. Can't be read: no guessing.
- **Wrong set:** the name of a wrong piece is read too, to notice a forgotten filter. Once the set is right in a slot, that waits until the player
  stops at a piece, so it doesn't slow down clicking through.
- **Gone too early:** a piece is still read after the player moved on. If it was the match, the app says to go back.
- **Before saving**, all of this has to hold: values the game can show, the right number of rolls together (8 or 9 on a 5★), no stat twice or the same as the main
  one, read the same twice, and a name from the list. The main stat's value comes from the list too, never from the picture.
  Of made-up pieces with one wrong digit, the first three checks alone caught 89%.

## Measured

On a test recording with snow (December 2026): about 0.1 seconds to judge a piece, about 0.45 to read one for saving. A look takes 6 ms, 20 times a second.
Three text readers work at once (about 50 MB each). Looks must never pile up: `shareWindow` waits for each to finish.

## Later

- **Suggest saved pieces that suit the character** when swapping. Only worth it if it knows which main stats and substats the character wants: a healing circlet
  for a damage dealer is worse than nothing. Needs a reliable list for every character, and none was found (2026-12-27):
  - The Genshin Helper Team's sheet ([REFERENCES.md](REFERENCES.md)) had nearly everyone, but it's free text and stopped in June 2026 (6.6). It moved to a new website, not looked at yet: check that first.
  - Game-data projects (genshin-db and the like) seem to have no build advice; only their descriptions were looked at. The wiki search found nothing either.
  - The game has an "Artifact Recommendations" button on the same screen. What it shows hasn't been looked at.

- **Teams:** group characters into the teams the player uses, to equip builds on all four without looking up each one.
- Other games: [LOADOUTS-OTHER-GAMES.md](LOADOUTS-OTHER-GAMES.md).
- Other window shapes than 16:9, HDR, and languages other than English.
