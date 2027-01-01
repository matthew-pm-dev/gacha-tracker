# Loadouts for another game: guide

For adding a second game to the Loadouts tab. Written 2026-12-27, right after Genshin went live. How the tab works is in
[LOADOUTS.md](LOADOUTS.md), reading screens in general in [SCREEN-READING.md](SCREEN-READING.md). Read both first; this only adds what's different or easy to miss.

**In short:** saving, builds, the roster and the screens carry over with a settings file. What has to be made new is that game's panel
(`src/games/gear/panels/<game>.ts`) and its wiki rules (`scripts/gear/<game>.ts`). HSR looks like the easiest second game, ZZZ needs more changes. Neither has been tried.

## Before building

1. **Is it needed?** Check what the game's own loadouts can do now.
2. **Its terms.** Genshin's were checked, the others' weren't. The rules at the top of LOADOUTS.md apply to every game.
3. **Does the idea fit?** It works because four random substats with their values are nearly a fingerprint. Gear without random stats doesn't need finding.
4. **Ask the user for pictures**, at full size: the screen for switching gear with a normal piece, the longest name, the shortest name, a piece the character wears, one somebody else
   wears, one nobody wears, one that isn't maxed, and one of the lower rarity. Then a recording of about 30 seconds, clicking through pieces in every slot.
   Both show the account number: keep them in `tmp/`, never commit them.
5. **Answer these from the pictures:**
   - What's always there and easy to find by color, to place everything else from? In Genshin that's the row of stars.
   - What moves when the name takes more lines?
   - Is the text on a plain background, or does something drift behind it? Is it lighter or darker than the background?
   - Does the panel change at once, or fade or slide?
   - What tells that the character on screen wears the piece? Is it the first one in the list, also with a filter on?
   - Does the game list a piece's substats in a fixed order? `compareLines` counts on it.
   - Does it mark recommended substats, and how?
   - Does it show the number of rolls itself?
   - Can its filter have two sets at once?

## What carries over

| Part | For another game |
|---|---|
| Saving, sharing pieces, backups (`src/db/loadouts.ts`) | As it is: everything has a `gameId`. No new database version |
| Checks, comparing, roll counts (`src/calc/gear.ts`) | Works from the settings, with the exceptions below |
| Roster, builds, order, filter plan (`src/calc/loadouts.ts`, `savebuild.ts`) | As it is |
| Teams (`src/calc/teams.ts`, `Teams.tsx`) | As it is: `teamSize` in the settings |
| A main character with several forms (`adaptive`, `AdaptiveCharacter.tsx`) | Most of it; see "The Trailblazer" below |
| The tab and its pages | Shows up once the game's settings have `gear`. Words, rarities, levels and the number of slots come from there too |
| Sharing, text readers, sounds, combining pictures | As it is |
| The reading loop (`gearReader.ts`), cutting out text (`gearscreen.ts`) | As it is |
| The panel: where things are, how lines are written (`src/games/gear/panels/`) | **New for every game.** `types.ts` says what it has to answer, `panels.test.ts` checks it |
| The updater: asking the wiki, saving lists, pictures and colors (`scripts/gear/frame.ts`) | As it is. What reads a game's wiki pages is new (`genshin.ts`, `genshin-parse.ts`) |

## Still made for Genshin only

Since 2026-12-31 the shared part and Genshin's are apart. Shared code never asks which game it is, and a game's panel and wiki rules never use another game's. What's left:

- **The button's words** are compared with `matchOwn`, which needs them to differ by more than a letter.
- **`gear.ts`:**
  - Values are compared to a tenth. `readSubstat` is Genshin's own (in its panel): others write a line differently and only share `findSubstat`.
  - `matchPiece` gets set and slot from the piece's name. When all pieces of a set have the same name, it always answers with the first slot.
  - `matchSlot` accepts three wrong letters: too many for short names like Head and Hands. Slots known by a number need something else.
  - Names are compared by the letters a to z only.
- **Words:** "artifact" is still written out on the settings page (`SettingsPage.tsx`) and in the name of one restore point (`db/beta.ts`).
  "Click through the list", "turn the filter off" and such have to match that game's screen too.
- **Elements:** colors come from `--el-<element>` in `index.css`. Elements with the same name in two games share a color.
- **Pictures:** a set's icon is the picture of one of its pieces. The names of the icon files are in the updater.
- **`gear.yml`:** when one game's update fails, nothing is saved for any. Change that when the second one comes.
- **Custom sets:** reading the set's name, and more; see "Custom sets, beta mode and advanced features" below.

## The games

From their wikis on 2026-12-27, for the stats. **Nothing here was checked on a game screen.**

| | Genshin | HSR | ZZZ |
|---|---|---|---|
| Gear | Artifacts, 5 slots | Relics: 4 cavern, 2 planar | Drive Discs, 6 slots by number |
| Fixed main stats | Flower HP, plume ATK | Head HP, hands ATK | 1 HP, 2 ATK, 3 DEF |
| Max level | 5★ 20, 4★ 16 | 5★ 15, 4★ 12 | S 15, A 12 |
| One substat roll | 4 possible values | 3 possible values | 1 fixed value |
| Rolls on a maxed piece | 8 or 9; 4★ 6 or 7 | 8 or 9; 4★ 6 or 7 | S 8 or 9; A 6 or 7 |
| Usual build | 4+1 or 2+2+1 | 4+2 or 2+2+2 | 4+2 or 2+2+2 |
| Piece names | Each its own | Each its own | The set's name for all six |

**HSR**
- **Paths and elements, like ZZZ's specialties and attributes** (decided 2027-01-01): the path's icon on every portrait, left of the element's, and every list filtered by path, element or both. Paths go in `weapons`, with `roles: true`; the updater has to fetch their icons.
- Two sets with two or more pieces is the normal case, and the filter plan handles it. Cavern and planar pieces are never in the same slot.
- SPD is a flat stat with a decimal: 2 / 2.3 / 2.6 per roll. See how the game rounds it, and the others, before trusting `rollCounts`: a value cut off instead of rounded would be refused.
- 12 substats: Effect Hit Rate, Effect RES and Break Effect are new; there's no elemental mastery or energy recharge among them.
- The fandom wiki (`honkai-star-rail`) has `Category:Relic Sets` (64), with `head`, `hand`, `body`, `feet`, `planarsphere` and `linkrope` in the infobox, and `Category:Playable Characters` (91) with `rarity`,
  `path` and `combatType`. The values are on `Relic/Stats`. How to find release dates and later buffs wasn't looked at.

**The Trailblazer** (HSR), from what the Traveler taught us
- **The big difference:** the Traveler has one set of artifacts for all elements, so what's set in the game doesn't matter. The Trailblazer's relics and light cone are saved
  **per path** by the game. So the active path does matter: it has to be the build's path when saving and when equipping, or the pieces end up on the wrong one.
  - Look for the path on the relic screen, to read it. If it isn't there, say which path to switch to, and don't take "Remove" (worn) as proof for the right one.
  - "Worn by" probably names the Trailblazer for every path. A piece worn on another path isn't free: "already on" has to mean on this path. Check in the game what it shows.
  - Because the game keeps them per path, switching builds is needed less there. Ask the user what they'd use it for before copying everything.
- **Reuse:** a build's own form (`element` on a build), the last one picked on the roster entry, one per team (`elements`), recommended substats per
  form, the choice of look with two pictures, and showing up under every filter as the newest form.
- **Change first:** all of it is called `element`. A path comes with its own combat type, so there the form is the path and the element follows from it. The path is also what the second
  filter is about (`weapons` in the settings), so both filters have to know the character's forms. Rename it to something neutral with that, stored data included (needs a database version).
- Order the forms newest first in the settings. The names of the two looks are also the names of their pictures on the wiki.
- Check for others who have more than one path (March 7th, as far as known), and whether the game counts them as one character.
- Light cones: the app saves no weapons so far. Decide that for HSR as a whole, not for the Trailblazer.

**ZZZ** (the plan, with newer facts: [LOADOUTS-ZZZ.md](LOADOUTS-ZZZ.md))
- The slot is a number behind the set's name, "Woodpecker Electro [4]", going by Genshin Optimizer's scanner.
- Rarity is a letter, not stars, so rarity and anchor both need another way.
- Rolls are exact: value divided by the fixed amount. Give `rolls` one number per rarity.
- **Twins:** in a simulation, 1,000 S discs of the same set, slot and main stat had about 2.5 pairs that looked the same; Genshin's rolls had none. Harmless, because
  the two are equally good. If the order of the substats varies and is ignored, it's about 60 pairs, so keep comparing in order.
- Wrong discs share single lines more often, so "only one line differs" comes up more, and that one costs a second reading.
- The fandom wiki (`zenless-zone-zero`) has `Category:Drive Discs` (41, not all of them sets) and `Category:Playable Agents` (64, with `releaseDate`). The values are on `Drive Disc`, with doubts marked for B rank.

**The others:** HI3's stigmata, Endfield's gear: not looked at. Start with question 3 above. Arknights has no gear like this.

## Order that worked

1. **A bare test page** that shares the window, reads one piece and prints it. It settled speed and accuracy before anything was built around it.
2. **Settings** (`src/games/gear/<game>.ts`): get roll values from game data or the wiki, then check them against real pieces. One wrong value makes the app refuse good ones.
3. **Lists** of sets and characters. Names are always matched against a list, never taken as read.
4. **Replay the recording**, then save, equip and swap.
5. **A try in the real game**, as early as possible. It turned up things no test had: the overview page's orange glow passing for stars, garbled names, and all the lessons below.
6. Daily updates, pictures, polish.

## What we learned about using it

- **Speed decides whether it's used.** Answer as soon as it's certain, and read the rest afterwards. Two lines that differ are enough for "next".
- **Nothing drifting by may cause a wrong "next".** The player moves on and never comes back to the right piece. When in doubt, look again.
- **Eyes are on the game.** One sound for next, another for "this one", and one big line to glance at.
- **Take what's clicked.** Every question about who wears a piece was in the way. The game doesn't show whose screen it is, so a warning about it would often be wrong.
- **Warnings are small and block nothing.** Every step needs a Cancel.
- **Don't make a list look like advice.** Saved pieces in a plain list were taken for suggestions, so it's folded and sorted by set.
- **Say what to filter for before starting**, large, with the icon. Off pieces come last.
- **Not an optimizer.** A general philosophy, not a rule: stay near the level of detail the game itself shows.
- Recommended substats and roll counts cost nothing extra: the first are told by color, the second are worked out when shown.

## Custom sets, beta mode and advanced features

Added 2026-12-29, after the first part of this guide. How they work is in [LOADOUTS.md](LOADOUTS.md) ("Custom sets", "Beta mode"). ZZZ has both since 2027-01-01: beta mode worked as it was, and a custom set there is only a name (`numbered`, `withOneName`), so the work on piece names below is only for games whose pieces have their own.
**Do it last:** get saving, equipping and swapping right in the real game first. All of it builds on the reader.

**Carries over as it is**
- Beta mode: the tag, the copies, "Manage beta", deleting it all (`calc/beta.ts`, `db/beta.ts`, `BetaMode.tsx`). It never looks at what kind of gear it is. The switch is per game (`betaMode`, `betaSince`).
- Hiding everything while advanced features are off (`calc/advanced.ts`), and beta mode ending with them in every game (`setAdvanced`).
- The player's own sets, deleting, moving and merging them (`db/customsets.ts`), also per game, and in backups. No new database version.
- Merging once a set is out, as long as the updater writes the new game's sets.

**Needs work**
- **Reading the set's name off the panel** (`SET`, `setPart`, `setLines` in Genshin's panel; `readSetName`): made for Genshin's green line "Name of the Set:(4)". It makes the other pieces add themselves,
  so get pictures of it: a set with a long name, and a piece with four substats, since both move it. It belongs in the layout per game.
- **`stars` and `released` on each set,** from the updater. Without them, picking a set isn't sorted newest first, less rare ones last.
- **An icon per slot** for the placeholder pictures, found by the slot's label.
- **`VITE_HIDE_SET`** is only in `genshin.ts`. Do the same in the new settings: it's the only way to try custom sets with real pieces.
- **The safeguard for set names** (`goneNames` in `scripts/gear/`): use it for the new list too. Pieces keep their set's name as text, so a corrected name on the wiki would turn them into empty slots, also for
  players who never use advanced features. The game itself never renames or removes a set, so a missing name is always a mistake on the way.
- **"Artifact" is written out** in more files by now: also `ArtifactRow`, `BetaMode`, `betaText`, `CustomSets`, `UnknownArtifacts`, `GearPieces`, `GearStatus` and the text on the settings page.

**HSR:** pieces have names of their own, so the idea fits. But a set has either the four cavern slots or the two planar ones:
- `placeFor` can suggest the newest custom set without that slot when the set's name wasn't read. That could offer a planar piece a cavern set. Keep the two kinds apart there.
- `setsWith` offers every custom set when moving artifacts, whatever its slots. Same thing.

**ZZZ:** the six discs of a set share its name, so what was built around piece names doesn't fit:
- `checkSet` refuses two pieces with the same name.
- An unknown disc *is* an unknown set: its name is the set's name. There's nothing to fill in piece by piece, so adding one should ask for the picture only, and make all six slots at once.
- `suggestSet` and `releasedSets` can only go by the set's name, not by half of its pieces' names.

**What we learned**
- **The app has no content that isn't out.** Players type or read it themselves, and it stays in their browser. That holds for every game, also for test data, screenshots and commit messages.
- **"Off" means it doesn't exist.** With advanced features off, there's no trace: no gray leftovers, no warnings about hidden things. Hidden pieces are empty slots, and saving an edit drops them. That's on purpose; the settings page says so.
  When adding a feature behind it, check every place that shows or counts builds, pieces, characters and teams.
- **Beta never changes live.** Changing a live build makes a copy, and an artifact that a live build has can't be tagged. Any new way to change a build has to respect that.
- **What's read while beta mode is off is live.** No question about it.
- **Merging and moving always ask.** Merging by itself was easy to miss.
- **Asking for less worked better.** The form for a new set had every piece's name at first. Now a set grows from pieces the player clicks anyway.
- **A tag doesn't look clickable.** A small switch with "Beta" or "Live" written in it does.
- **A refused click must be seen to have done something:** the switch bounces back at once, and a message says which build is in the way. Several messages stack, and a success doesn't clear them.
- **Old live artifacts are only in the way** in "Manage beta": it lists those saved since beta mode was first turned on.

**Try before it's done:** hide a real set, save its pieces as custom ones, take the setting out and merge. Beta mode on: change a live build, and see that it's untouched. Turn advanced features off with a custom piece in a live build
(empty slot), on again (it's back), and once more with an edit in between (gone). Remove a character with only hidden builds. Delete everything beta, then restore.

## Finding a highlight

How the recommended lines were found, for the next game that marks something with a faint bar: don't look for a color, because the background can be anything. Compare the
brightness just beside the text with the gaps above and below. In Genshin it was about 31 (of 255) brighter with a bar, between -9 and 2 without. Set two limits (above 20 yes, below 10 no) and leave what's
between open. Learn from it only when it's sure whose screen is open.

## Testing without the game

Put the recording in `tmp/`, open the tab on the dev server, and run this in the browser's console. After that, sharing gets the recording's pictures instead of a window:

```js
const wait = (ms) => new Promise((r) => setTimeout(r, ms))
const still = async (seconds) => {
  const v = Object.assign(document.createElement('video'), { src: '/tmp/loadouts/rec.mp4', muted: true })
  await new Promise((r) => { v.onloadeddata = () => { v.currentTime = seconds }; v.onseeked = r })
  await wait(300) // the first picture can be black
  const c = Object.assign(document.createElement('canvas'), { width: v.videoWidth, height: v.videoHeight })
  c.getContext('2d').drawImage(v, 0, 0)
  return c
}
let now = await still(6.5) // set `now` to another still to "click" another piece
const screen = Object.assign(document.createElement('canvas'), { width: now.width, height: now.height })
setInterval(() => screen.getContext('2d').drawImage(now, 0, 0), 33) // it has to keep drawing, or no pictures arrive
navigator.mediaDevices.getDisplayMedia = async () => screen.captureStream(30)
```

- Note which second shows which piece, and one that shows a piece of another character.
- Also play the whole recording: stills don't have the drifting things or the changes between pieces.
- Try: save, equip with a wrong piece in between, swap, cancel, a piece that isn't maxed, and leaving the tab while sharing.
- **Simulate the settings:** make random pieces from the roll values. Every one must be accepted (`fitsTogether`). Change one digit and see how many are caught (89% in Genshin), and see
  how often `rollSplit` is right (99.3%).
- After editing, the dev server can keep serving an old copy ("does not provide an export named …", sounds that stay silent). Touch the file and reload before looking for a bug.

## Traps on the live site

- Every update of the site removes the old files, also the automatic daily ones. A page open since before then can't load anything new. So load what a reader needs when its page
  opens (`prepareOcr`), not at the click. Everything else is caught by `src/lib/updates.ts`, which reloads the page.
- Test that with two builds: open the first, replace its files with the second, then go on using the page.
- The dev server and the live site don't share data. Builds saved while testing aren't on the live site.
- Pictures are about 5 MB for Genshin. Keep them small, and load them only when shown.
