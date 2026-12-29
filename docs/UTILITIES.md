# Utilities tab: design

Small helpers for playing a game, separate from tracking it. Built 2026-12-26 with one: Arknights'
recruitment helper. A game gets the tab, and its icon in the sidebar, when its settings have `utilities` (`src/games/types.ts`).

Genshin's artifact loadouts have a tab of their own: [LOADOUTS.md](LOADOUTS.md).

All utilities share the one tab for now, one after another (`src/ui/UtilitiesView.tsx`), to keep the
tab bar short. Decide how to organize them once a game has several.

Building another one that reads the screen? Start with [SCREEN-READING.md](SCREEN-READING.md).

## Recruitment helper (Arknights)

The user shares the game's window and opens a recruitment slot. The app reads the five job tags
live, and lists the combos that guarantee a 4★ or better. It follows refreshes and other slots by itself.

- `src/ui/RecruitHelper.tsx`: what's shown · `src/ui/recruitReader.ts`: the loop, look → find → read → report
- `src/lib/screen.ts`: sharing a window, reusable for other helpers · `src/lib/ocr.ts`: reading text (Tesseract)
- `src/calc/recruitscreen.ts`: finds the tag buttons · `src/calc/recruit.ts`: tags, covered tags, combos
- `src/games/recruit/`: the rules (`arknights.ts`) and the operator list (`arknights.json`, written by the updater; don't edit it)

**Privacy:** the picture is read in the browser and never sent anywhere. The text reader's files (about 7 MB)
come from the app's own site, only once a window is shared or a screenshot is read.

**Finding the tags.** The buttons are found by color (dark, or blue when picked) and arrangement: three equal
boxes in a row, two right below. The window's size and title bar don't matter. If the game changes that
screen, "What the app sees" shows whether the tags still get outlined.

**Covered tags.** The game draws its own pointer, so the browser can't leave it out of the picture.
- One or two tags covered while the rest are the same: the last clear reading stays, and a message says which tag is covered.
- Anything else unreadable: no combos until all five can be read. After a refresh an old tag must never be reused.
- "Supporter" half covered reads as "Support", also a real tag, so part of the word that was there counts as covered.
- Only one wrong letter is allowed in a tag: half of "Senior Operator" is close to "Top Operator".

**Combos.** Every set of up to three tags, worked out for a 9:00 timer: 3★ to 5★ can come, Top Operator gives
only 6★ (and is the only way to get one), Senior Operator without it only 5★. These rules are in the game's own data.

**Order** (asked for by the user): highest guarantee first, then the fewest possible operators, so combos with more
tags usually come first. A combo is left out when a shorter one gives exactly the same operators. More than 12 operators start folded.
Within a combo the lowest rarity is first: when a lower one can come, it nearly always does, so that's what the combo is worth.
- "Show combos that can give a 3★" (off by default) adds the rest, last.

**Timer.** It's read every second too, from its place above the tags. If it's not 9:00 when combos are listed, a red
warning says so, and the browser tab's title too. 3:50 is fine as well when robots are listed. With only robots
listed, anything but 3:50 gets the warning. Only times the game can show are accepted.
- Specks of dust drift over this screen and spoil about one reading in five, so everything but the digits is removed first (`keepDigits`).
- One odd reading changes nothing: a time counts once it's read twice in a row, and "can't read it" shows after four misses in a row (`nextTimer`).
- The note above the combos has the same size in every state, so the list doesn't move when it turns into the warning.

**Picked tags** turn blue in the game (`pickedButtons`). The app shows them blue too, and tints the combos they make in their rarity's color (`bestPicked`): not those that
are only part of another one, but several when the picks only fit in separate combos. Robots only when the timer is at 3:50, or
when the picks make no other combo. Between readings the app glances at just the buttons, five times
a second (`glance`), so a pick shows right away; new tags are read as soon as they stop changing.

**Robots** (1★, on by default) have their own group, because no timer allows both a robot and a 5★: robots stop at
3:50, 5★s start at 4:00. It lists combos where only a robot can come, then those with a robot or a 4★ (Nuker: THRM-EX
or Cutter). Left out: robots mixed with 2★s and 3★s, like Medic alone. The Robot tag isn't always needed: Elemental
is always PhonoR-0. The advice is 3:50 exactly, since a shorter timer makes dropped tags likelier.
Both tick boxes are remembered (`recruitShow` in the game's settings).

- Not covered: the game sometimes drops a picked tag, less often with a longer timer, and the guarantee goes with it. The app says so.
- Compared with the wiki's 4★ and 5★ lists on 2026-12-26: 82 of 91 entries the same. The other 9 differ only by operators the wiki's July 2025 lists leave out and the game's list has.

**When sharing stops.** The bar on top of the page has a stop button too ([SCREEN-READING.md](SCREEN-READING.md)). Leaving the Utilities tab stops it, and that bar says so
before it slides away. Closing the game ends it too. The last results stay on screen however it stops, until a new share or screenshot. After 10
minutes without new tags a popup asks whether to stop, and again after another 10; it goes away by itself when new tags come in.

**Limits.** The window has to be picked again for each session (browsers don't remember it). The game can't be minimized. Phones can't share a window, but can read a screenshot.

**Screenshots** (`ScreenshotButton`, for any helper): picked as a file, or pasted with Ctrl+V anywhere on the page. A clip of just the
tags is enough; without the timer in it, nothing is said about the timer. Reading one ends the sharing. If one tab ever has
two helpers with this button, decide which one gets the paste (for example the one under the mouse).

**Updater:** `scripts/recruit/update.ts`, daily on GitHub (`recruit.yml`) or by hand. It takes the list in the
in-game "Recruit Rules" text and each operator's tags. If a name, tag or rule doesn't add up it changes nothing
and the job fails: a wrong list would promise guarantees that aren't there.
- **When updates stop**, it opens a GitHub issue (`staleProblems`): after 45 days without a change to the source's recruitment file, or 120 days without new operators. Closing it means "seen"; it closes by itself once updates come in.
- Why those numbers, from the source's history since December 2023: its file changes about every 14 days, at most 36 apart. Operators are added about every 92 days, at most 105 apart, in mid January, April, July and October.

**Later:** results on top of the game (a small always-on-top window, which the Loadouts tab has: `src/lib/floating.ts`), for people with one screen.
