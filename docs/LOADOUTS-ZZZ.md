# Loadouts for ZZZ: plan

Written 2026-12-31. **Everything works and is on the site since 2027-01-01: saving, equipping, swapping, teams, custom sets and beta mode. Improved and announced agents, the last of step 7, were built the same day.** Read [LOADOUTS.md](LOADOUTS.md) (how the tab works) and
[LOADOUTS-OTHER-GAMES.md](LOADOUTS-OTHER-GAMES.md) (what carries over, lessons) first. Once what's at the end was tried in the game, move what lasts into those two and delete this file.

## Goal

The same as in Genshin: save what an agent wears, find those discs again, swap, teams. And a structure where a fix to the shared part reaches every game, while
a game's own part can change without touching another game.

## Shared and per game

| Shared, written once | Per game |
|---|---|
| Sharing the window, overlay, sounds, text readers | **Settings** (`src/games/gear/<game>.ts`): slots, stats, roll values, levels, rarities and their labels, team size, filters, words |
| The reading loop: when to look, combining pictures, reading twice, match / miss / unsure, noticing a piece was put on | **Panel** (`src/games/gear/panels/<game>.ts`): where things are on that game's screen, and how its lines are written |
| Builds, teams, order, conflicts, beta mode, backups | **Lists and pictures**, written by the updater |
| All pages of the tab | **Wiki rules** for the updater (`scripts/gear/<game>.ts`) |
| The updater's frame: fetching, saving safely, pictures, colors, problems | |

Rules that keep it that way:
- Shared code never asks which game it is. It asks the settings or the panel.
- A game's panel and wiki rules are never imported by another game's. What two games need goes in the shared part.
- Every panel passes the same set of tests (`panels.test.ts`): finds nothing on an empty picture, one line per substat, only stats from its settings, and so on.
- The panel is loaded with the game's Loadouts tab, not with the site.
- **New CSS classes get a specific name**, like `.loadout-...` or `.disc-...`: every style applies to the whole app, and a clash gives no warning. Rules in [CLAUDE.md](../CLAUDE.md), "Conventions". `index.css` gets split up after this work, so leave existing styles where they are.

### What a panel answers

`src/games/gear/panels/types.ts`. Settled with Genshin's code and ZZZ's pictures side by side. For ZZZ:

- `find`: the black bars, and the "S" for the rarity. Nothing while it's still fading in, or while the game asks "Switch?". That question can stay longer than the half second after which the reader says "nothing in view", so it will need to hear "wait" too.
- `slot` and `name` come from the same line. `wornBy` can compare a picture instead of reading text.

**Built (2027-01-01):** `panels/zzz.ts` with tests, and `zzz.ts` (settings).

- All screenshots are read right at six sizes, 1600x900 to 4K. In the recording all 8 discs were right at the first try, in 0.13 s (0.22 s at worst); wrong ones were refused, and both discs put on were noticed, also the one taken from someone else.
- **Tried in the real game (2027-01-01):** all slots, nearly all sets (not Soul Rock), and searching. Two things failed, and were fixed and confirmed there: a "[2]" on its own line was read together with the tail of a "g" or "y" above it (King of the Summit, Wuthering Salon, Moonlight Lullaby), and a short word like "PEN" now and then isn't seen at all, so there's a second try at another size. `bench.ts` counts misreadings of all pictures at nine sizes: 28 of 99 before, none after.
- Names and values are read apart, in any color (`bright`): the white reader doesn't see orange. A small two-line name is read as two lines.
- The bars must be black *and* the value at full brightness: while the "Switch?" question fades away, the bars are black already.
- Try it: `tmp/loadouts-zzz/try.html` on the dev server (only on the user's PC). Replays: `tmp/loadouts-zzz/replay/`, `pics.ts [size]` and `bench.ts <sizes>` for the screenshots, `replay.ts` as for Genshin.

What the shared reader does that matters for ZZZ (from rereading it, 2027-01-01):

- **It combines up to 30 looks by keeping the darkest of each point** (`keepDarkest`). A look from during the fade would leave the text gray for good. So `find` says nothing until the bars are fully black.
- **A piece with the same substats as the last one counts as the same piece** and gets its answer (`judge`). The slot is compared too since ZZZ, where values come in few sizes.
- **An A disc has no highest level in the settings**, so it would count as "not maxed". It gets its own message: only S ones can be saved.
- **The "Switch?" question only costs a wrong message** ("can't see ..."), if it stays open for more than half a second. The same disc is recognized again afterwards, and being put on is still noticed.

A game can get more than one panel: the theater helper will read Genshin's weapon screen. The reader takes whichever panel it's given.

## What changed in the Genshin part (done 2026-12-31)

No stored data changed. How each change was checked:

| Change | Checked |
|---|---|
| `gearReader.ts` split into the shared loop and Genshin's panel | The recording played into the old and new reader: the same pictures of lines, texts and answers in all 701 looks, for saving and for finding. Same speed (about 140 ms until an answer) |
| Columns, words, rarities and levels come from the settings | Position and text of everything on six pages at five widths, and the overlay at four sizes: the same |
| `scripts/gear/update.ts` split into `frame.ts` and `genshin.ts` | Both versions on a copy with lists and pictures missing: the same files |

**Confirmed in the real game** (2027-01-01): saving, equipping and swapping work as before, just as fast. Not tried there: an unknown set, which only tests cover.

The replay is `tmp/loadouts/replay/` (only on the user's PC): `node tmp/loadouts/replay/replay.ts <folder with src> <file to write> keep` or `find`, with `live` at the end for the speed. Old code to compare with: `git archive <commit> src | tar -x -C tmp/base`.

## What's known about ZZZ

From the wiki and Genshin Optimizer's ZZZ part (MIT), 2026-12-31.

- **Six slots, by number.** 1 HP, 2 ATK, 3 DEF. 4: HP%, ATK%, DEF%, CRIT Rate, CRIT DMG, Anomaly Proficiency. 5: HP%, ATK%, DEF%, PEN Ratio, DMG of one attribute (Wind since 3.0).
  6: HP%, ATK%, DEF%, Anomaly Mastery, Impact, Energy Regen.
- **The slot is written behind the set's name:** "Woodpecker Electro [4]". Genshin Optimizer reads both from there. So name and slot come from one line, as in Genshin.
- **Level is "Lv. 15/15"** in the panel, and the second number gives the rarity: 15 is S, 12 is A.
- **Substats, one roll, S rank:** HP 112, ATK 19, DEF 15, HP% 3, ATK% 3, DEF% 4.8, CRIT Rate 2.4, CRIT DMG 4.8, Anomaly Proficiency 9, PEN 9. Always the same amount, 8 or 9 rolls on a maxed disc.
- **The game shows the extra rolls** as "+2" behind a substat's name. With fixed amounts, the value must be the amount times one more than that: every line checks itself.
- **Main stats at the highest level, S:** HP 2200, ATK 316, DEF 184, 30% for HP, ATK, attribute DMG and Anomaly Mastery, DEF 48%, CRIT Rate 24%, CRIT DMG 48%, Anomaly Proficiency 92, PEN Ratio 24%, Impact 18%, Energy Regen 60%.
- **32 sets**, two new ones about every second or third version. All have an icon; one picture per set, not per slot.
- **About 60 agents.** Attribute, specialty and rank are categories on the wiki, not in the infobox. Seven specialties. Special attributes (Frost, Auric Ink, Honed Edge, Genesis Flare) are grouped under their parent in the game's own filter; Lumiflux has its own. Pyrois is I rank, the only one.
- **Pictures:** portraits, small round icons (like Genshin's side portraits), stat, attribute and specialty icons. Namecards are very wide strips (about 7:1), so they don't suit a page's header. Mindscape art can, but only behind the agent: [CHARACTER-ART.md](CHARACTER-ART.md).
- **Does the game have loadouts by now?** Nothing in the wiki's notes for 2.0 to 3.4 (3.5 isn't filled in yet).
- **Terms** (updated 2026-03-24, searched by keyword, not read in full): as in Genshin. Nothing found on reading the screen. "Cheats" are what may give an unfair competitive advantage, and HoYoverse decides.

### The disc screen

From screenshots and a recording at 2560x1440, 60 pictures a second.

- **List on the left, the disc's panel in the middle, the six slots in a wheel on the right.** From the top left, counterclockwise: 1, 2, 3, then 4, 5, 6 up the right side. An empty slot shows its number.
- **Each stat sits in its own black bar**, name on the left and value far to the right. The bars are pure black, so the text should be easy to read. Only the set's name and the headings are on a dark, blurred picture of the agent.
- **A long set name takes two lines** ("Notes From the Chained [2]"), and everything below moves down by 42 pixels. The panel has to be found by its bars, not by fixed positions.
- **"Anomaly Proficiency +3" takes two lines inside its bar**, in smaller letters. Without a "+" it's one line of normal size.
- **Substats have no fixed order**: HP% above HP on one disc, CRIT Rate above ATK% on another. Names don't say flat or percent, only the value does.
- **Orange names look like the recommended substats** for the agent on screen: the same stat is orange for one agent and white for another. The "+2" is always orange, so only the name's color counts.
- **Main stats are written** "Fire DMG Bonus", "PEN Ratio", "2,200" with a comma.
- **Discs that aren't maxed:** "Lv. 0/15", "Lv. 9/15". At Lv. 0 there are three or four substats. With three, everything below moves up by one bar, and the next bar is the set's name under "Set Effect", which must not be taken for a substat. With four it looks like a maxed disc, so
  only the level tells them apart: read it first, and skip the rest if it isn't 15/15.
- **The button tells whether the agent wears the disc:** "Remove" when they do, "Replace" for another disc in a filled slot, "Equip" in an empty one.
- **In an empty slot the game selects the first disc in the list**, which the agent doesn't wear. So "first in the list" never means worn; only "Remove" does.
- **The border around the selected disc and slot pulses strongly between yellow and green.** Don't use its color or brightness for anything, and leave it out when checking whether the picture changed.
- **Whoever wears it is shown only as a small round portrait**, without a name. See below.
- All values seen fit the table above: amount times one more than the "+", 8 or 9 rolls, and the six main stats seen.

**What moves** (from the recording)

- **Another disc or slot: the panel is empty at once, then fades in from top to bottom**, without sliding. Done after 0.13 s for a slot, 0.2 s for a disc. So a change is easy to notice: all bright text is gone for a moment. During the fade the values are readable
  but gray, and the black bars come last: wait until they're black before reading.
- **After that the panel holds still.** Only the blurred agent behind it moves, outside the bars. Combining many pictures, as in Genshin, is probably not needed.
- **Equipping has no hotkey**, unlike Genshin: the mouse goes down to the button every time. In the recording 0.8 and 1.2 s passed between a disc showing up and the click, so there's about half a second to say match or wrong before the click.
- **The mouse pointer ends up on the button's word**, and the button turns yellow with black letters while it's pressed. "Replace" and "Remove" start alike, so read the button only while it's black, and allow for the pointer covering a letter.
- **After equipping, "Replace" becomes "Remove"** about 0.1 s after the button goes dark again. The panel stays as it is, the disc in the wheel flashes white, and the list keeps its order, so the worn disc isn't first until the slot is opened again.
- **A disc someone else wears: the game asks first**, "... is currently equipped by [name]. Switch?", with everything else dark and blurred. That's not a new disc, nor a closed screen: wait. After "Confirm" the same disc fades in again, for a moment still with "Replace", then "Remove".
  Confirming trades the two discs: the other agent gets the one this agent wore.
- **That question is the only place with the wearer's name in text.** It comes too late for the match, but could confirm a portrait.
- **The disc screen has no way to another agent** (confirmed by the user): changing agents means leaving it. When the screen was gone, don't assume it's still the same agent.

### What differs from Genshin

- **No name for whoever wears a disc.** In Genshin "Equipped: ..." also tells the app whose page is open, so it can warn when a build is being saved from the wrong character, and learn recommended substats only for the right one. Here the portrait has to be compared with the
  agents' icons. **Nice to have, not critical (user):** when it isn't recognized, it's "worn by someone else", and nothing may wait for it or fail without it. Never guess a name. One icon per agent is probably enough, outfits don't seem to change the portrait;
  check that with an agent who has one (Lucy, for example) when fetching the icons. The panel's answer is therefore "who wears it, if known", not a line of text.
- **Two discs can be exactly alike** (in a simulation, 2 or 3 pairs among 1,000 of the same set, slot and main stat). Harmless: they're equally good. But "worn by" can then name someone else, so nothing may depend on it.
- **A wrong disc differs in fewer lines**, because there are fewer possible values. The "+2" helps: it's a second thing to compare.
- **Rolls don't have to be worked out.** `rollSplit` with one amount per stat should already give the exact number.
- **No character with several elements.** `adaptive` stays empty.
- **Teams of three.**
- **Custom sets** are built around five different piece names. Here all six have the set's name, so a custom set is only a name (step 8).

## Decided (user, 2026-12-31)

- **It's needed:** ZZZ has no loadouts at all, not even limited ones like Genshin's.
- **Only maxed S discs.** Unlike Genshin's 4★ sets, no A set is worth using: they're upgrade material. So no A values in the settings, and an A disc gets a message that only S ones can be saved.
- **No W-Engines.** Weapons aren't part of builds in any game, and that isn't planned. Reading weapons comes to Genshin separately, for the Imaginarium Theater helper ([TODO.md](../TODO.md)). ZZZ has no mode that needs much swapping of W-Engines.
- **Beta mode and custom sets are needed**, in ZZZ and later in HSR. They come last, once the rest works in the real game, but they're part of the job.
- **The worn disc is always first in the list**, also with a filter on, as in Genshin (also seen in a screenshot). So saving works the same way.

- **Sounds:** the same as Genshin's, for every game. Sounds from each game, and choosing your own, may come later ([TODO.md](../TODO.md)).
- **Only advise a filter when it's needed.** Without one, the game puts the sets it recommends for the agent first in the list, in a fixed order. So when a build's sets are those, no filter is needed. That takes the game's own recommendations per agent (`recommended`, see step 5). Without data for an agent, advise the filter as in Genshin.

## Needed from the user

Nothing at the moment. The screenshots and the recording (`rec.mp4`, 20 s: every slot, then two discs put on, the second one from another agent) are in `tmp/loadouts-zzz/`, only on the user's PC. Keep them for testing. They show the account number, so they're never committed.

## Steps

1. ✓ **Safety net.**
2. ✓ **Look at ZZZ's pictures** and settle what a panel answers.
3. ✓ **Split the Genshin part.**
4. ✓ **ZZZ reader test**, on the recording and in the real game. Not seen yet: main stats other than HP, ATK, DEF, ATK%, Anomaly Proficiency, Anomaly Mastery, PEN Ratio and Fire DMG.
5. ✓ **Lists and pictures**, by the daily job (`scripts/gear/zzz.ts`, `zzz-parse.ts`). One game failing doesn't stop the other: what it had half written is undone, and the run fails at the end.
   - From the wiki: the 32 sets with S discs, the agents, portraits, round icons (`sides`), disc pictures (`pieces`, one per set; a few have a faint square behind them, so show them cut round), and the icons of attributes, specialties and stats. Attribute, specialty and rank are only in the pages' categories.
   - `short` is what the game calls an agent ("Rina"). `special` is an attribute of their own, with its own icon: Frost counts as Ice, Auric Ink as Ether, Honed Edge as Physical, Genesis Flare as Fire. Lumiflux (Remielle) counts as none of them. Pyrois is I-Rank, 5 in the list. An attribute or specialty that isn't known yet: the agent is left out and a GitHub issue says so.
   - `recommended` (`zzz-recommended.json`): the two sets the game lists first for an agent, the one for 4 discs before the one for 2. From the game's data, the first build in `alt_build`. Confirmed in the game with six agents: Remielle, Jane, Ellen, Alice, Astra Yao and Ju Fufu. It seems to stay as it was when the agent came out. `slot4` and `slot2` in the same data are something else, probably newer recommendations: Dawn's Bloom for Ellen, where the game lists Polar Metal, and another answer for 31 of 65 agents. What the game lists after the two isn't known (for Remielle, Wuthering Salon), so a build with any other set gets the filter advice. It comes from Nanoka's live version, and only for agents already on our list; if that can't be read, the list stays as it was.
   - Not yet: art for the top of an agent's page and its colors (polish step), icons for the slots (the game only has numbers).
6. ✓ **Save, equip, swap, teams, overlay** in ZZZ. Built (2027-01-01), and tried in the real game: saving, equipping (4+2, 2+2+2, with and without the filter), swapping, editing, a disc someone else wears, an A disc, empty slots. The recording was played into the page as the shared window: all six discs saved, then found, and the one taken from someone else noticed as equipped.
   - What's different is in the settings, not in the code: `numbered` (a disc is known by its slot's number: on its picture, "[4]" behind its name, "disc 4" in sentences), `wearerHidden` (the page never says "not worn", only "not equipped").
   - **No filter when it isn't needed:** if all sets with two or more discs are among the two the game lists first, the page only says "Look for these sets", and single discs of those sets are looked for along with them. If even one isn't, it advises filtering for all of them as in Genshin (`filterPlan`, `listedFirst`).
   - Six discs in a row: stats below the picture at every width, two in a row on phones.
   - **Specialties are roles** (`roles` in the settings): their icon is on every portrait, right of the attribute's, as in the game, and every list of agents can be filtered by attribute, specialty or both. The specialties are right below the attributes, in the same columns, with the sorting on the right; when it gets narrow, both bars stay together and go below the search and the sorting. Genshin only has weapons, and a filter for those under "Add character".
   - Agents have their short names ("Rina") on tiles and in teams, and are sorted by them (`shownName`); their own page has the full one, like the Pull tracker. Searching finds both. **The rule (user, 2027-01-01): on tiles and in teams, always the name on the game's agent select**, also for who goes by both in the story, like Yanagi. **The banner at the top of an agent's own page keeps the full name** ("Tsukishiro Yanagi"): that's on purpose, don't shorten it. They come from the game's data on Nanoka (`en` in `character.json`, live version only). That site could be gone any day, so then everyone keeps the name they have, and new agents get `brief_name` from the wiki (`withGameNames`). The two only differ for Astra Yao and Pan Yinhu, whom the game doesn't shorten.
   - **Orphie & Magus go without "Magnusson", for good** (decided 2027-01-01): it made the name hard to read. `SHOWN_AS` in `zzz-parse.ts`, with the whole name as `full`; `displayNames` in `src/games/zzz.ts` for the Pull tracker.
   - A disc's substats show upgrades as the game does ("+2", `upgradesShown`), without the first roll. The line under a build still counts all rolls, as the game and the community do.
   - An A disc gets its own message. It can have only two substats, a B disc maybe only one, so the panel is found with fewer bars when the letter isn't gold. While the game asks "Switch?", the overlay says to answer that first.
7. ✓ **Polish** (2027-01-01). See "For the UI session" below for what to keep in mind.
8. ✓ **Custom sets and beta mode** (2027-01-01, only tried in the browser so far). Beta mode needed nothing. A custom set is only its name here: every slot gets it (`withOneName`), the forms don't ask for pieces, and its placeholder picture is a disc.

Steps 3 and 6 ended with a try in the real game.

HSR comes after that. It should only need a panel, settings and wiki rules. If it needs changes to the shared part, that part wasn't shared well enough: fix it there.

## For the UI session

The final look will differ a lot from today's, so agree on it with examples before building. Done (2027-01-01): the disc in the sidebar, the top of an agent's page with its button colors, closer portraits ([CHARACTER-ART.md](CHARACTER-ART.md)), the game's own attribute colors, short names, the hole in the discs, and the two below.

- **Announced agents:** like Genshin's, only from HoYoverse's own posts. How: "Upcoming characters" in [LOADOUTS.md](LOADOUTS.md).
- **Improved agents:** "Newest & buffed" counts an agent from the patch that improved them ("Potential Vision"), and `buffed` comes from the wiki every day (`withPotential` in `zzz-parse.ts`). Each improved agent gets new versions of several skills and one new skill, "Potential Awakening: ..." or "Awakened Potential: ...": its version is the date.
  - **So far 13**, all the same as in HoYoverse's "Potential Activation" posts: 2.5 Ellen, Soldier 0 - Anby, Soldier 11, Burnice, Grace · 2.6 Harumasa, Lycaon · 3.1 Jane, Nekomata, Rina · 3.2 Koleda · 3.4 Ju Fufu, Vivian.
  - Ellen was the first, with a trial of it in 2.0, and Anby got hers in 2.3. Both got the awakening in 2.5, so that's their date.
  - Don't use the wiki's "Potential Silhouette" items for it: Ju Fufu's and Vivian's were missing. Nor the category "Awakened Potential Skills": Lycaon isn't in it. Anything the wiki misses can go in `buffs` in `zzz.ts`, by hand.

Keep in mind:
- Settled, keep it: the two filter bars and how they get narrower, and the "+2" on substats.
- Shared pages serve Genshin too. A difference goes in the settings (like `roles`, `numbered`), and Genshin's pages get checked after every change.
- `index.css` isn't split up yet ([TODO.md](../TODO.md)). Until then, the CSS rules in [CLAUDE.md](../CLAUDE.md) apply.
- Art shown at another size means other saved sizes (`width` in `wanted`). Delete a picture to have it fetched again.
- The equip page has to fit in the window (`useFit.ts`). Check it at 1920x900 while sharing, with a team and a build of several sets.
- A game's screen can be imitated on the dev server: replace `navigator.mediaDevices.getDisplayMedia` with the stream of a canvas that shows a screenshot from `tmp/loadouts-zzz/`.

**Not tried in the real game yet:** equipping a whole team one after the other, and beta mode (changing a live build should save a beta copy and leave the live one alone). Custom sets can only be tried once the game has a set the app doesn't know.
