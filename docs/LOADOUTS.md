# Artifact builds: design

Saves which artifacts a character wears, and finds them again among hundreds. Genshin first; made so other games with
similar gear mostly need their own rules. On Genshin's Utilities tab. Read [SCREEN-READING.md](SCREEN-READING.md) first.

## Rules it has to keep

It only looks. Browser screen sharing, everything read on the device. No game memory, files or servers, no simulated clicks
or keys, no automatic equipping. An always-on-top window would be fine, drawing inside the game not.
Genshin's terms (May 2026, searched by keyword) say nothing about reading the screen, but leave HoYoverse free to decide what counts as unfair.
Check the terms of each game before adding it.

## How it's used

- **One screen for everything:** a character's artifacts, on the screen for switching them, one piece at a time.
- **Saving:** the worn piece is always first and selected, also with a set filter on. The player goes through the five slots; a beep means go on.
- **Equipping:** the app says which set to filter for. The player clicks one piece after another: a beep means next, another sound means this one.
  The slot is read off the screen, so any order works. The big set comes first, so the filter is set only once.
- A filter for the main stat isn't suggested: the game sorts good ones to the top.
- **Whose piece it is:** the button under the panel says "Remove" only on what the character on screen wears ("Switch" on anything else, or
  "Equip" when the slot is empty). Only those pieces tell the character's name. With an empty slot the game selects a piece of someone else, or of nobody: the app asks,
  with its own sound, and the player can use it anyway or go on. Never refuse it: builds sharing pieces is what this is for.
- Only fully leveled pieces: 5★ +20 and 4★ +16. No weapons.
- A rerolled piece is another piece. When one can't be found, the player puts on another and edits the build.
- Pieces are kept once and shared between builds. Replacing one offers to change the other builds that have it.

## Files

- `src/ui/LoadoutHelper.tsx`: the page · `src/ui/LoadoutPieces.tsx`: a build's pieces · `src/ui/gearReader.ts`: the loop
- `src/calc/gearscreen.ts`: finds the lines on the panel · `src/calc/gear.ts`: turns text into stats, checks and compares
- `src/calc/loadouts.ts`, `src/db/loadouts.ts`: builds · `src/lib/sounds.ts`: the beeps
- `src/games/gear/genshin.ts`: slots, stats, roll values · `genshin-sets.json`: sets and piece names, by `scripts/gear/update.ts` (daily, `gear.yml`)

## Reading

- **Lines** are placed from the row of stars, because names take one to four lines. The stars must be separate: a glow of the same color once passed for them.
- **Things drifting by** are bright and the text stays, so the darkest of several pictures at every point leaves only the text (`keepDarkest`).
- **Another piece** is noticed by text going dark (`textReplaced`). Something drifting over it only makes it brighter. The panel changes within one frame.
- **Miss:** two lines that differ are enough at once. One differing line is read again first. **Match:** all four.
- **After a match** it keeps watching. The button turning to "Remove" means it was put on. Another piece in the same slot before that means
  the player went past it, and the app says so until they're back. Going to another slot is taken as done.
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

- The final layout: pick the character first, then save or equip a build for them, like most character planners do. The name then doesn't have to be read,
  so don't put more work into recognizing names.
- When equipping starts, show the sets to filter for first and large, with their names and the icon of each set's flower:
  - 4+1: filter for the big set.
  - 2+2: filter for both at once, and say in each slot which of the two to check. The lists stay short, and that's faster than changing the filter.
  - Off pieces: show the set, and suggest either filtering for it or turning the filter off and clicking only pieces of that set (usually faster).
- Other games: their rules, panel layout and names; check first what loadouts they have themselves.
- Other window shapes than 16:9, HDR, and languages other than English.
- An always-on-top window.
