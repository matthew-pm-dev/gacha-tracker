# Artifact builds: design

Saves which artifacts a character wears, and finds them again among hundreds. Genshin first, and ZZZ since 2027-01-01
(what's different there: [LOADOUTS-ZZZ.md](LOADOUTS-ZZZ.md)). On each game's Loadouts tab. Read [SCREEN-READING.md](SCREEN-READING.md) first.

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
  have to be turned to the front first. Only the last one left is named. No text may sound like there's an order: "Start anywhere, the order doesn't matter."
- **The slots are in the game's order everywhere** (`equipOrder`), off pieces too. They were last once, to get players to do them last, which was confusing for anyone going fast.
  - 4+1: filter for the big set. 2+2: filter for both at once, and each slot says which set to look for. Changing the filter takes longer than a few more pieces.
  - Off pieces are listed below that, with their own icon: turn the filter off and click only pieces that look like it (usually faster), or filter for the set. On the slots, they have a hint of their set's own color (see "Genshin's look").
- A filter for the main stat isn't suggested: the game sorts good ones to the top. The list of slots does show the main stat of the sands, goblet and circlet,
  for players who want to filter further anyway. Keep it there as information, away from "Filter for these sets".
- **Overlay** (`src/lib/floating.ts`, `FloatSlots`): a small window over the game with the message and all slots, for playing on one monitor. Works with the
  game in borderless (tried 2026-12-29); true fullscreen isn't supported. Nothing to click in it: that would take the player out of the game. It stays from one
  build to the next.
  - **"Use overlay"** is a switch next to the share button, saved per game (`useOverlay`), on until the player turns it off. On: the overlay comes and goes with the sharing, or opens at once when it's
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
- **An empty slot isn't filled by itself.** The game selects the first piece of its list when an empty slot is opened, without a click. The button says so ("Equip"), so that piece is only offered ("Add this one", `offer`).
  Any other piece clicked there goes in as usual, and so does the first one once it's put on.
- **A piece that can't be saved clears its slot** (not maxed, too low a rarity, or not readable; `clearSlot`): keeping the one clicked before it would save something else than what's selected. Not while editing, where nothing changes without a confirmation.
- **Help texts are for players who know the game.** Say what to do, not why, and don't explain what they can see in the game. Beginners don't use loadouts.
- Only fully leveled pieces: 5★ +20 and 4★ +16. No weapons.
- A rerolled piece is another piece. When one can't be found, the player swaps that slot of the build.
- Pieces are kept once and shared between builds. Replacing one offers to change the other builds that have it.

## The tab

- **Level of detail:** a general philosophy, not a rule. Stay near what the game itself shows; optimizers go far beyond that (how good each roll was, for example).
  Totals and a character's attributes are fine.
- **Characters:** the ones the player added, plus everyone with builds. Search, filter by element (with counts; several at once, as in the game), sort. "Add character" lists all others, newest first,
  and opens the page of the one picked. The Traveler is one entry.
- **Order:** favorites (the star on a portrait) first, then the newest, where a buffed character counts from the first day of that patch: those are the ones played
  most. On the same day the new character goes first, so a patch's own characters always come before the ones it buffed. The updater finds buffs on the wiki: the game gives older characters an extra talent for them (Hexerei, Stellar-Conduct), listed under "Additional Talents" with
  their version. Not for the Traveler, who gets one all the time. Buffs of another kind go in `buffs` in `genshin.ts`, by hand. ZZZ's are its "Potential Vision": see [LOADOUTS-ZZZ.md](LOADOUTS-ZZZ.md), "Improved agents".
- **Upcoming characters** (next patch): "Show upcoming characters" under "Add character", off by default (`showUpcoming`), also decides whether the team editor offers them.
  They have an "Upcoming" tag and sort as the newest. Ones the player added stay when it's off, and their builds carry over to the release. How they get in: [Upcoming characters](#upcoming-characters).
- **The Traveler** (`adaptive` in `genshin.ts`, `AdaptiveCharacter.tsx`) can have any element, and wants another build for each. The game keeps one set of artifacts for all
  of them, so the element set in the game doesn't matter for saving or equipping: it's only how the app sorts their builds (`element` on a build).
  - Their page has a button per element. The last one picked is remembered (`element` on the roster entry). In a team, it's remembered for that team only (`elements` on the team).
  - Element filters: they come with every element, colored as that one. With several picked it's the one they got last (Cryo first, Anemo last): the newest is usually the one
    played. A click opens them with the element shown, without changing the last one picked. Adding them to a team gives them the element shown.
  - Sorted by newest, they count from the day the element shown came out (`released` in `adaptive`; add new elements there by hand).
  - Builds from before there were elements count as Anemo, the one everyone starts with (`elementOf`). The pencil after a build's name moves them.
  - "Duplicate" also asks for the element, to use a build for two.
  - Aether or Lumine is asked once, on their page, and used everywhere. The link to change it is at the bottom: the game doesn't let players change it, so it's only for a wrong click. Until then it's the picture of both.
  - Their good substats are set by hand, the same for every element: ATK%, CRIT Rate and CRIT DMG (`goodSubstats`). That suits Cryo and Pyro, the ones people play. What the
    game recommends could be for the element they have in the game instead. It's still saved per element (`recommendedFor`), but not shown.
- **Removing a character** with builds asks first, and makes a restore point. They stay in their teams, where a click still opens their page.
- **Teams** (`Teams.tsx`, `src/calc/teams.ts`): only a shortcut to up to four characters (`teamSize`). The first page has two views, Characters and Teams: a player
  picks one or the other, not both at once. It opens on the one used last (`loadoutsView`), and "back" on a page goes to the one it was opened from. A team has no builds of its own: all of a
  character's builds are on their page, and some can be attached to the team (see [Shared artifacts](#shared-artifacts)). Someone can be in several teams.
  - A click on a member, or anywhere else on the team's box for the first one, opens their page with the whole team on top, to go from one to the next while equipping. Sharing and the overlay stay on. The team is in the address
    (`?team=`), and the browser's "back" goes to the first page, not through the members one by one. Opened from the list, a page has a button per team they're in, below its header (`TeamLinks`; not in it, where "Add build" beside them looked like it was for the team; from the fifth team on, behind "more"). It stays on their page and shows that team.
  - The editor sorts like the Characters view (one setting for both, `rosterSort`). It lists the player's own characters in that order, so they're easy to find. Turning off a switch (`addedOnly`, remembered, on by default) lists everyone; those who aren't added yet are added when the team is saved. Enter in the search picks the only one left and clears it,
    so a team can be typed; not explained in the app.
  - The order of the members is changed in the editor, by dragging their portraits (on touch screens too) or with the arrow keys on one (`SortableCards`, `noGrip`).
    A click takes them out.
  - The boxes are dragged into order like the Overview's cards, with the mouse also by a portrait (`byButtons`); on touch screens by the dots, which also take the
    arrow keys. The two columns are separate (`column` on a team, `columnsOf`), so a team stays where the player put it when others come or go: that's how they find it.
    A dragged team slides in where it's dropped and pushes down only what's below (`moveToColumn`). Teams never trade places, not even straight to the side: tried and dropped. Nothing evens the columns out: all in one is the player's choice.
    A new team goes on top of the shorter column. On narrow screens the second column is below the first (`moveInStack`). Teams saved before this have no `column` and keep the place they had (`inColumns`). On the dots, up and down stay in the column, left and right change it.
    "Delete" on a box (and in the editor) asks first, and leaves an undo. "New team" is beside the views, so it's never below a long list.
  - Kept as a per-game setting (`teams`), like the user's own events, so backups have them. Adding data from a file adds the teams that aren't there yet.
- **A character's page** has its own address. Each build is a box with its five pieces: icon, main stat, substats with stat icons. CRIT DMG has the CRIT
  icon with a ring, because the game uses one icon for both. Buttons have words, not only icons, except the small pencil after a build's name, which turns the name into a text field on the spot (for the Traveler, with the element beside it). Enter, the checkmark or clicking elsewhere saves, going to another window keeps it open, Escape doesn't, and an empty name keeps the old one.
- **Mouse over a piece** for a card like the game's, with the builds of all characters that use it. On touch screens, tapping a piece opens the swap screen, which shows the same card.
- **Recommended substats** are gold. The game's own choice: it puts a lighter bar behind them, for the character on screen. The app remembers it per character while
  saving, swapping or equipping (`recommendedLines`, `learnRecommended`), so it fills in with use. Only when it's sure whose screen is open: the last worn piece was theirs.
  When equipping, the match being put on counts as that.
- **Rolls** are the number in brackets, the first one included. Worked out from the values when shown, never saved (`rollSplit`): of made-up pieces, 99.3% came out right.
  A few values can come from two numbers of rolls; then it's the likelier one.
- **Good substats:** a line under each build adds up the gold ones, with their rolls (`substatTotals`). It starts with all those rolls
  together, because that's how players describe a build ("34 substats"), so it says only "substats". It stays on one line down to phone widths, where the names go and the icons stay. Main stats aren't in it. No line until the app has seen which ones are gold.
  Nothing on the page explains rolls, gold or swapping: players know the notation, and the pieces show a swap icon.
- **Order of the builds:** dragged by the dots or any empty part of the box (`SortableCards`, as on the Overview); on touch screens only by the dots, which also take the arrow keys.
  New and duplicated builds come last. Kept as `order` on the build, and it doesn't count as a change to it. Up and down buttons are the alternative if dragging doesn't feel right.
- **Swapping:** clicking a piece (or an empty slot) changes only that one, for a piece read off the game or one from another build. Old and new are side by side
  before anything changes. The ✕ on the old one only takes it out of this build, with an undo.
- **Editing** (`SaveBuild` with `edit`): the page for adding a build, with this one in it, to change several pieces in one go. A piece clicked in the game only goes in after "Replace" or "Add", on the page or in the overlay (`askAbout`, `accept`): otherwise whatever is open in the inventory, or a click in the wrong slot, would replace something. The next piece clicked takes the place of the question. The name can be changed too; the pencil is still there for only that.
- **Everything for equipping fits in the window** on a 1080p screen, also with the sharing bar, a team and warnings (`useFit.ts`). It measures itself and gets tighter in steps (`data-fit`, 0 to 4; `.equip-page` in `index.css`), only as far as needed.
  What's read once, like the set filter, shrinks first. The row of artifacts at the bottom never does. Adding something to this page: check it at 1920×900 while sharing, with a team, warnings and a build of several sets.
  Nothing moves from one message to the next: the message box and the artifacts have room for their longest text from the start. Keep it that way.
- **Picking a saved piece** when swapping is a folded list, by set and main stat. It isn't advice, and shouldn't look like it (see "Later").
- **Duplicate** asks for the name first, filled in as "Main (1)" and selected. Cancelling makes no duplicate.
- **A new build's name** is suggested from its sets (`suggestBuildName` in `src/calc/setnames.ts`): "Noblesse" for a 4-piece, "Emblem + Noblesse" for two pairs (the newest set first), "4pc Moonlight + Woodpecker" when one of several has four (only possible with six slots), "Main" or "Build 2" without a set bonus. It follows the artifacts until the player types a name, and is selected once all slots are filled.
  A name the character already has gets a number ("Noblesse 2"). Editing a build never changes its name.
- **Short names of sets** are `short` in `genshin-sets.json`, picked by hand for all sets out by 2026-12-31 (approved by the user). The updater guesses them for new sets (`shortSetName`), never changes one that's there, and opens a GitHub issue with what it picked, marked if it's ambiguous.
  The guess: up to the possessive (Silken Moon), or up to "of" and the like (Crimson Witch), or the first word (Noblesse). If that's a vague word, short or also used in another set's or piece's name, then what comes after the "of" (Paradise Lost) or two words (Golden Troupe). It gives the approved name for 46 of 58; the rest is usable, but not what players say (Petra, Clam), which no rule can know. Sets the player adds are guessed the same way.
- **Names:** the character comes from the page, not from the screen. The name on screen is only compared, for the "Worn by …" note. The Traveler
  and the Wanderer have the player's own name (`ownNames`), so the first name read is taken. Builds saved under a name with a wrong letter are shown under the right one (`characterFor`).
- **Sharing** goes on while moving between characters and builds, and stops when leaving the tab. Its button is in the header, for starting and stopping; the bar on top of the page can stop it too ([SCREEN-READING.md](SCREEN-READING.md)).

## Shared artifacts

Two characters can't wear the same artifact. The rules are in `src/calc/conflicts.ts`. All of it only informs: nothing to confirm, nothing is blocked.

- **Attached builds:** nobody wears all of their builds at once, so on a page opened from a team, "Use in this team" says which ones count there (`builds` on the team, only ids; one or more). They come first, with a slight tint in the color of the character's buttons. Their order among the other builds stays what it was (`orderWithout`).
  Someone with attached builds is only compared by those, and their other builds say nothing. Without any, all of their builds count, because the app can't know. For the Traveler, only builds of the element they have in that team.
  Ids of deleted builds stay in the list and are ignored, so undoing a delete brings the build back in its teams. A beta copy of an attached build takes its place in beta teams, and joins it in live ones (`copyInTeams`).
- **Portraits:** in a team, an artifact has a circle for everyone else in the team who needs it (`Wearers`), made like the game's own mark for who wears something: slate circle, cream rim, the head from the side sticking out at the top, on the picture's right corner. The pictures (`sides/`) are the ones the game uses there. In a beta build they stay in that corner and the artifact's Live/Beta switch gives way: on a page wider than 920px two fit beside it, with three it goes below them. Who isn't out yet has their normal portrait in the circle.
- **"Show shared artifacts"** above the members turns it off for that team (`quiet`), for a conflict that doesn't matter. Then nothing is said about its members at all, also not that one was just equipped.
- **Just equipped:** while equipping, the app remembers who each artifact was seen on (`justEquipped`, by artifact and not by build, so a build that was stopped halfway counts for what was really put on). Equipping someone else with it says so, in a team or not.
  It goes when that character gets another artifact in the slot, or after the hours chosen in "Backups & settings" (`wornHours`, 3 by default, or not at all). Changes made without the app aren't seen, so it says "You just put this on …", not who wears it. The beta account is kept apart. Not in backups.
- **On the equip screen:** a note above the filter with both kinds, and the portraits on the slots, also in the overlay. The just equipped ones are looked up once, at the start. "Ignore recently equipped" clears the list (not "forget", which sounded like deleting builds), for going on to another team with the same artifacts.

## Files

- `src/ui/LoadoutsView.tsx`: the tab, the characters and adding one · `CharacterBuilds.tsx`: a character's page · `RemoveCharacter.tsx`
- `SaveBuild.tsx`, `EquipBuild.tsx`, `SwapPiece.tsx`: the three things that read the game · `GearStatus.tsx`: their big box
- `GearPieces.tsx`: pieces and their card · `CharacterTiles.tsx`: portraits and filters · `gearText.ts`: what they share · `looks/`: a game's own look
- `useGearScreen.ts`: the shared window and the small one on top · `gearReader.ts`: the loop that reads it, the same for every game
- `src/games/gear/panels/`: what one game's panel looks like and how its lines are written (`genshin.ts`), what the reader asks it (`types.ts`), and tests every panel has to pass · `src/calc/gearscreen.ts`: cutting out text, removing what drifts by · `src/calc/gear.ts`: turns text into stats, checks and compares · `src/calc/equipping.ts`: what was found and put on
- `CustomSets.tsx`, `AddSet.tsx`, `UnknownArtifacts.tsx`, `useUnknownPiece.ts`, `src/calc/customsets.ts`, `src/db/customsets.ts`: sets the player adds
- `AdaptiveCharacter.tsx`: choosing the Traveler's element and look, and whose Pyrois it is in ZZZ (`looks` in the game's settings)
- `src/calc/conflicts.ts`: shared and just equipped artifacts, builds attached to teams
- `Teams.tsx`: the teams, their editor, and the row of members · `src/calc/teams.ts`: changing the list of teams
- `src/calc/loadouts.ts`, `src/db/loadouts.ts`: builds · `src/lib/sounds.ts`: the beeps
- `src/games/gear/genshin.ts`: slots, stats, roll values · `genshin-sets.json`, `genshin-characters.json`, `genshin-announced.json`: by `scripts/gear/update.ts` (daily, `gear.yml`). The game never renames or removes a set, so when a known name is gone from the wiki, the list of sets stays as it was and a GitHub issue says so (`goneNames`): saved artifacts have the old name
- `src/assets/gear/genshin/`: portraits, namecards, profile art, pieces and icons, by the same updater; `art.ts` finds them by name. About 23 MB, each loaded only when shown
- **The page is at most 960px wide** (`.character-page`), for the namecard: stretched further it gets soft. The line under a build has short names (`short` in `genshin.ts`), so it stays on one line there. When it doesn't fit, half of the stats goes down together (3 and 2, not 4 and 1), centered. Their order is `totalsOrder`: crit first, then ATK%, HP% or DEF%, EM and ER
- **Artifacts in a row** (`.piece-row`): between 500 and 800px of page width, the picture is above the stats, so all five fit in one row. The range covers the page's width on both sides of the sidebar's jump to the top, so the row doesn't break and come back while resizing
- How the banner on a character's page was made, and how to do it for another game: [CHARACTER-ART.md](CHARACTER-ART.md)
- **Namecards** (`cards/`, 840x400): behind the top of a character's page (`.character-head.art`), the one for friendship 10. The same while saving, equipping or swapping. Full color, darkening to near-black only near the button, one setting for all (`--banner-fade` in `genshin.css`). Tried and dropped: heavier (dull on some), to the page's color from early on (fog over half of it), no fade (the button blends in), fading to cream like the game (too bright on a dark page). The Traveler has no friendship, so theirs is "Achievement: Orbits", whose two stars are the twins (picked by the user). Those and names that differ on the wiki are in `CARDS_BY_HAND` in `scripts/gear/genshin.ts`. Upcoming characters have none until they're out
- **Profile art** (`profiles/`, 572px high): the character in front of their namecard (`ProfileArt`), from the game's profile screen. The portraits are squares that cut off hats and hair. One placement fits nearly everyone, since the game puts the faces in about the same spot; who doesn't fit is listed in `faces` in `genshin.ts`. Hats, horns and ears stick out above the box, beside the team's cards or the link back, as in ZZZ (sizes, rules and why: [CHARACTER-ART.md](CHARACTER-ART.md)). The wiki's pictures that are cut off at the top get the missing part from the whole drawing (`scripts/art/genshin-tops.py`, 143px more in the file). Who still doesn't fit stops at the box's edge: `genshin-cutoff.json`. All fade out at their right end. A soft dark shadow sets them apart from the namecard, since many have the same colors; one setting for all. Tried and dropped: stronger (a smudge on light cards), a light edge (a halo around hair, worst on white). The Traveler has none in the game, so theirs were made by hand from a wish picture (see REFERENCES.md), placed like everyone's: `aether.webp` and `lumine.webp` (both higher and a little larger than usual, without his raised arm; her sparkles are above the name on all three), and `traveler.webp` with both, a bit smaller, until one is picked. The updater leaves them alone. New characters: check theirs once, a rare pose needs a line in `faces`. `danica.webp` is edited by hand: the teapot and cup are gone, so she carries her name on the tray. The updater leaves it alone; deleting it would bring them back. Ineffa and Escoffier are edited too. All of them are made by `scripts/art/genshin-profiles.py`
- **Button color** (`genshin-colors.json`): on a character's page, `--accent` is a color from their namecard, so buttons, links and highlights fit it. The updater takes the hue there is most of (`scripts/gear/color.ts`) and gives everyone the same lightness (OKLCH), so the dark text is equally readable on all. Hand changes are kept. Without a namecard it's the element's color

## Genshin's look

Built 2027-01-02, only for this tab. `look` in the game's gear settings switches it on; `src/ui/looks/genshin.css` has all of it and is loaded with the tab (`looks.tsx`). It only counts while `data-look` is on the page's root. Another game's look gets a stylesheet of its own next to it: guide and lessons in [GAME-LOOKS.md](GAME-LOOKS.md).

- **Slate windows, and the game's gold for lines, corners and headings. The gold never changes.** The character's element only shows as light: the page's background, a soft shine at the top of a window, a thin outer edge, and the portraits' backgrounds.
- **The gold line with notched corners** is on builds, the filter box, and artifact slots until they're found (brighter on the open one). Not on teams or the sharing box: on everything, it stops meaning anything.
- **Element backgrounds are evened out** (`--calm`, `--dim`, `--turn`), because the same strength looks bolder in some colors: pyro and geo were like a flash when opening a character. Less color at the same brightness turns red into salmon, so pyro is also darker and a little further from orange. Names, edges and icons keep their color.
- **Off pieces:** a faint tint and the set's name in the set's own color until it's found (`color` in `genshin-sets.json`, `offColor`). Picked from the art by the updater for new sets (`scripts/gear/setcolor.ts`), never gold if anything else can be seen; changes by hand are kept. **Anything really close to the 5★ color is toned down until it isn't**, or it looks like a rarity. Sets the player added, or without a usable color: pale gray-blue.
- **Equip page:** the filter and the sharing box are side by side, so both stay large and it still fits. The diamond in front of the title is gray and hollow while not sharing.
- **Logo:** the game's own white one, unaltered, instead of the page's title. **Font** for headers and names: Alegreya (free license, in `src/assets/fonts/`), drawn 12% larger because it's small for its size, with `lining-nums`. Tried: Philosopher (too compact), Marmelad and Averia Serif Libre (too plain). No fonts from the game.
- **Favorites** have the game's own star, traced as a drawing, in ZZZ too. Gray until it's on. On a click it shrinks and comes back in its new color, as in the game (0.25 s). On mouse over it swells and lights up, but only a favorite is yellow; that's ours, the game has nothing there.
- **The Equip button's small star is right beside the word,** and both sit 1px above the middle. With more space between them the word looked off center, though the two together weren't. The game solves it with a graphic two thirds of the button's height at the left end, and the words a quarter of the height right of the middle: tried, too bold for this page.
- **The overlay** has the same slate, gold line and set colors, and no more: it's small and read at a glance. The colors that say what's done stay as they are.
- **Nothing moves by itself.** Only the background fades over when going to a character of another element.

## Upcoming characters

In Genshin and ZZZ. Part of the daily updater: `scripts/gear/announced.ts` (the rules) and `hoyolab.ts` (the posts, the pictures) write `src/games/gear/<game>-announced.json`. **Only what HoYoverse has made public itself:** no beta data, leaks, roadmaps or sites that show the game's files.

- **Who:** characters with an announcement on HoYoLAB ("drip marketing") for the next patch. Genshin's come after the current patch started, ZZZ's from 12 days before it to 9 days after (`Rhythm`: `early`, `secondHalf`). The wiki's "Upcoming Characters" isn't used: it has Dainsleif, announced in 2020.
- **ZZZ:** posts titled "Agent Record | <name>", with a name that's only a part of the whole one ("Cecilia"). The wiki's page gives the rest: "Cecilia Lorei", and attribute and specialty, which HoYoverse's picture shows as icons. It's looked up again every day, so both names are the wiki's and have to be exactly the same to count as out.
- **Weapon and rarity** aren't in the announcement. They come from the wiki once it has them, usually around the livestream; until then the app says it doesn't know the rarity, and the weapon filter leaves them out.
- **Portrait:** cut out of the announcement's picture (`saveUpcomingArt`), in `src/assets/gear/<game>/upcoming/`. The place is the same for everyone in a game; if it misses the face, replace the file by hand and it's kept. A GitHub issue asks to check every new one. ZZZ's posters are long, with the agent at the bottom, so it's measured from there. The face was in it for 28 of 30 agents (not Zhao and Orphie), in a wide square; the first two (Cecilia, Hugie) were cut closer by hand. **That size is on purpose (user, 2027-01-01):** a bit closer than Genshin's, to suit ZZZ's tiles, but further away than agents who are out, so it's clear that it's other art and not a leaked portrait from the game.
- **Released:** when the wiki lists them as playable *and* their release date has come (`outBy`), since its editors set that by hand. Then the wiki's portrait is used.
- **Names:** some are announced with a full name and released with a part of it (Kyryll Chudomirovich Flins, Columbina Hyposelenia). `isWho` and `characterFor` take them for the same.
- **Something wrong:** the list stays as it was, and it goes in the GitHub issue "New characters need a look": the posts can't be read, nobody was announced 14 days into a patch, or someone isn't playable
  3 days after their patch's second half started. It closes itself when solved; closing it by hand means "seen".

## Custom sets

For artifacts the app doesn't have yet, like for players with early access. Everyone else never needs them: the updater adds every set that's out. So it's all behind **"Advanced features"** on the settings page
(`advanced`, a global setting). **On by default**, or nobody would find beta mode; "Disable this feature" in beta mode's "i" turns it off, with a message that says where to turn it back on. **Turned off, everything made with them is out of sight too** (`src/calc/advanced.ts`): beta builds, teams and characters (also in live teams), and artifacts that are beta or not of one of the game's sets. Those leave an empty slot; a live build with nothing else isn't shown. Custom sets aren't read either. The data stays until something changes it: saving a live build drops the artifacts it hides, without a question. Removing a character also deletes their hidden builds. Beta mode is turned off along with advanced features (`setAdvanced`). The app should act as if advanced features didn't exist. **The app itself has no content that isn't out**; what's in a custom set is typed or read by the player and stays in their browser and backups.

- **Adding one** happens while saving or swapping (`AddSet.tsx`): when a piece was read fine but its name isn't in the list (`unknown` in `gearReader.ts`), there's "Add to a custom set", on the page and in the overlay. It only asks for the set's name, filled in if it could be read, and a picture. With the name of one the player has, the piece goes into that one (`withFound`). Once saved, the piece on screen is read again, without clicking it again.
  In the overlay the form takes the place of everything else, because a browser only allows one such window. It's gone when the overlay is closed.
  "Custom sets" on the first page is only for managing them: editing (when something was read wrong) and deleting. It had "+ New set" until the pieces could add themselves; typing names in by hand isn't needed any more.
- **The other pieces add themselves:** the panel says which set a piece is of, in green under the substats (`setPart`, `readSetName`). If that's one of the player's sets and it has nothing for that slot yet, the piece's name is added to it without a question (`placeFor`), once
  both names were read the same twice. So the set has to be called what the game calls it. If the set is one the app has, the piece's name was only read wrong, and nothing is offered. If the set's name can't be read, the form picks the newest set without that slot.
  Read only for pieces that aren't in the list, so it costs nothing otherwise. Of 13 saved pictures, all came out right, also a name on two lines.
- **The names are all the reader needs** (`matchPiece`); it never looks at the picture. A set can be saved with some pieces missing.
- **Checks** (`checkSet`): no name twice, no name of a piece that's in the app; a warning for one that's close, because until it's added the reader takes it for the other one.
- **Pictures:** the slot's icon on a tile, in one of six styles (`SET_STYLES`, `.set-icon.custom`).
- Kept as a per-game setting (`customSets`), like teams, so backups have them; adding data from a file adds the sets, and missing pieces to ones with the same name. Pieces have their set's name as text, so renaming a set renames it in them too.
- **Managing them** (`UnknownArtifacts.tsx`): a section in the "Custom sets" window, only there when there are any, by old name. Click some (Shift+click takes a range, not explained in the app), then delete them or move them to a set, the game's or the player's own. Only sets that have the slots are offered. They're listed newest first, 4★ ones last (`newestSets`), after the suggested one and the player's own; `released` and `stars` come from the updater. It asks before anything is moved, with the old and the new set.
  Under each are the characters whose builds have it. A click on one only shows theirs, with the names of the builds, until "Show all"; that needs no list of characters, however many there are. More than four are folded up. What's no longer shown is no longer selected, so nothing out of sight gets deleted.
- **Moving a whole set:** "Move to…" on one of the player's sets puts everything in another one and deletes it. A set that looks like it, by its name or half of its pieces' names, is suggested (`suggestSet`). A moved artifact that's already saved there becomes the same one (`movePieces`).
- **Once the game's list has a set** the player has as their own (by its name or half of its pieces' names), a window on the first page asks whether to merge (`releasedSets`, `MergeReleased`), only with "Advanced features" on. Nothing happens without a yes: it did it by itself once, and that was easy to miss. "Not now" is until the page is reloaded; "Merge…" next to the set in "Custom sets" asks again. Until then the player's set counts, not the real one of the same name.
  Artifacts of a set the player deleted come along if their old name is only nearly the same. With exactly the same name they're simply of a known set again, without a question.
- There's a restore point before all of these.
- **Trying it** without a set that isn't out: put `VITE_HIDE_SET="Name of a Set"` in `.env.local` (git-ignored), and the dev server doesn't know that one. Take it out again, and the set "comes out". Only the dev server looks at it (`HIDDEN` in `genshin.ts`).
- **Unknown artifacts:** deleting a set whose artifacts are in builds asks what to do with them, and names the builds. *Keep:* they show as "Unknown set" with a gray placeholder, and are of no use until they're put in a set again: not equipped, not offered when swapping, not in the good substats (`isKnown`).
  They can only be replaced. The old name stays on them as text, only to find their set later; the window for managing them is the only place that shows it. *Remove:* their slots become empty, after a restore point; builds stay, also with nothing left in them.

## Beta mode

For players whose beta account is a copy of their live one plus things that never reach it. One switch (`betaMode`, per game) instead of a second browser profile. Only there with "Advanced features" on, and only counts then. What the tag (`beta` on artifacts, builds, teams, characters and custom sets) does is in `src/calc/beta.ts` and `src/db/beta.ts`; the switch, its "i" and the "Manage beta" window are in `BetaMode.tsx`.

- **On:** what's new gets the tag; artifacts that were saved already keep what they have. Changing or duplicating a live build makes a beta one, "Main (beta)", and the live one stays whole (`saveLoadout`). Removing an artifact from one too. Beta builds come first, with a tag and a tint (`--beta-box`, `--beta-line`) that's clearly stronger than a used build's, since some characters' own color is pink too, and the overlay says "Beta". The page's background is very slightly tinted (`.beta-mode`); keep it subtle. Genshin's look has a thin pink line along the top instead.
- **The switch is at the top right of every page where the mode matters,** also while saving, equipping and swapping. Switched halfway through: what was read stays, and the mode when it's saved counts. Equipping starts over, because the other account wears other artifacts. A beta build is closed with a message when beta mode goes off (`onSwitch` in `CharacterBuilds.tsx`).
- **Off:** beta artifacts work like ones of an unknown set (`canUse`): gray, not equipped, not offered. Beta builds can only be looked at, renamed, duplicated, deleted or made live, and come last.
- **A beta artifact that's read for another build while it's off** is on the live account too, so it loses the tag. The same goes for a character who is added or gets a build.
- **Teams** follow the same rules (`teamToSave`, `saveTeam`, `tagTeam`). On: a new one is beta, and changing who's in a live one makes "Team 1 (beta)"; only renaming it, moving it or picking an element doesn't. Off: gray, and can be moved, deleted or made live, not opened or edited; a character's page doesn't list them (`canOpen`). A click on one, or on an artifact of a beta build, shakes it and says to turn on beta mode (`refuse.ts`, for any click that isn't possible right now).
  Characters in a team that's saved or made live without beta lose the tag. "Delete everything beta" takes beta teams, and a beta character stays while a live team has them. While it's on, they're on top of their columns (`betaOnTop`), like beta builds. That's only how they're shown: what's saved is their place without it, also when something is dragged meanwhile (`arrangeOnTop`), so they're back there when it's off.
- **By hand:** "Tag as beta" or "Make live" on a build (artifacts that live builds have too stay live), a small switch on each artifact of a beta build, with "Beta" or "Live" written in it (as a plain tag it didn't look clickable), and "Manage beta" for many artifacts, newest first and by the day they were saved, so a session is one click. An artifact that a live build has can't be tagged as beta; the app says which build (`tagPieces`), and the switch bounces back. If it was saved without beta mode by accident, tagging that build is the way. It opens with the beta ones. Live ones are only listed when they were saved after beta mode was first turned on (`betaSince`, which starts over when everything beta is deleted): an account can have hundreds from before. A beta build stays beta when all of its artifacts are made live, so it still gets cleaned up. Shift+click takes a range, not explained in the app. A custom set has a checkbox under "Edit".
- **"Delete everything beta"** lists what goes and asks once; there's a restore point first (`betaPlan`). If a live build has a beta artifact after all, it loses it, and the window says so. A character stays while they have a live build, and a set while a live build has a live artifact of it.
- **When a set comes out,** its beta artifacts don't come along to the live game. So the window that offers merging offers deleting them first (`deleteReleasedBeta`): beta builds with nothing left go too, and anything not tagged is merged.
- A change to a build is only offered to others of the same kind, live or beta.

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

- Other games: [LOADOUTS-OTHER-GAMES.md](LOADOUTS-OTHER-GAMES.md).
- Other window shapes than 16:9, HDR, and languages other than English.
