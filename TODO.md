# To-do log

Changes and fixes to make later. The user adds to this whenever they notice something while using the
app, and the list gets worked through in a later work session.

**Adding something:** put a line under "Open" in any wording, even a few words, or tell Claude to add it.

**For agents:**

- When the user mentions something to add, log it here. **Adding an entry is not a request to build it**; build only when they ask.
- Keep what the user asked for intact. Put your own findings and suggestions under a separate "Notes" line, so it stays clear which is which.
- Newest entries go at the bottom of "Open", with the date added. Ones marked ultra low priority stay below them.
- When an entry ships, delete it (git keeps the history) and update PLAN.md if it changes something described there.
- Bigger features that need a design discussion go in [PLAN.md](PLAN.md); leave a one-line pointer here if useful.
- This file is public like the rest of the repo: no personal data or spending figures (see "Privacy" in [CLAUDE.md](CLAUDE.md)). Personal notes go in `private/NOTES.md`.

## Where to pick up: Genshin loadouts

*(2026-12-30.)* Teams, builds attached to teams, warnings about shared artifacts and the Traveler's builds per element are done. What's left, in the recommended order; the details are in the entries under "Open".

1. **Instructions page.** Moderate. Set aside for now; plan the contents with the user first.
2. **The character's full stats with a build equipped.** Complex. Needs a source for base stats and weapons, and a way to pick each character's weapon.
3. **Suggest saved artifacts that suit the character.** Complex. Needs a reliable list of the stats each character wants; none found so far.

The warning about artifacts that were just put on someone works and isn't in the way so far (tried by the user, 2026-12-31). Only if that changes with longer use: a way to ignore one for the session.

Not confirmed with the real game yet: equipping a whole team one after the other, to see that sharing and the overlay stay on from one member to the next.
Also not yet tried in the real game: equipping with the new look (2027-01-02), and switching beta mode halfway through.

## Open

- **Loadouts for ZZZ: what's left** *(added 2026-12-31)*. Everything is built. Not tried in the real game yet: equipping a whole team one after the other, and beta mode.
  - Notes: after that, move what lasts from [docs/LOADOUTS-ZZZ.md](docs/LOADOUTS-ZZZ.md) into the two general loadouts docs and delete it, as it says at its top.
- **Loadouts for HSR** *(added 2027-01-01, after ZZZ's look)*. Saving, equipping, swapping, teams, custom sets and beta mode, like the other two. Paths and elements both as icons on the portraits and as filters, like ZZZ's roles.
  - Notes: the guide is [docs/LOADOUTS-OTHER-GAMES.md](docs/LOADOUTS-OTHER-GAMES.md). It starts with screenshots and a recording from the user. Until it's built the tab shows an "under construction" page: when it ships, remove `gearSoon` (settings, `tabs.ts`, `Layout.tsx`, `GamePage.tsx`), `LoadoutsSoon.tsx`, its styles and `src/assets/soon/`.
- **Nanoka first, wiki as the fallback: look into it for every game Nanoka has** *(added 2027-01-01)*. Find out whether the pattern ZZZ's short names use is worth it elsewhere: the data from the game's own files if it's there, otherwise the wiki.
  - Notes: of our games it has Genshin, HSR and ZZZ (`gi`, `hsr`, `zzz` in its `manifest.json`); not HI3, Arknights or Endfield. ZZZ uses it for recommended sets, portraits and short names.
  - Notes: sites like it can be taken down any day. So nothing may depend on it: what's already saved stays when it's gone, and the wiki covers new things (`withGameNames` in `scripts/gear/zzz-parse.ts` is the example). Only the `live` version, never what isn't out. `sources.yml` warns when it's been gone for a week.
- **Split up `index.css`** *(added 2027-01-01, after the ZZZ loadouts work)*. All styles are in one file and apply to the whole app, so features can break each other without a warning. Until then the rules in [CLAUDE.md](CLAUDE.md) ("New CSS classes get a specific name") apply.
  - Notes: a job of its own, with every page compared before and after. Once it's done, update those rules.
- **Custom artifact sets: own pictures, and later custom weapons** *(added 2026-12-29)*. Everything else is done (behind "Advanced features").
  - Asked for: the player's own pictures, kept only in their browser. The app itself has no beta content.
  - Notes: new stored data, so Dexie version, zod schema and `BACKUP_FORMAT`. Shrink them before saving, with a limit, since backups and restore points have them too.
- **Arknights' shop** *(added 2026-12-24, as part of the Arknights tracker)*. Its pull tracker and banner list are built; the shop still only has the Monthly Card.
  - Notes: needs the items and prices the game shows. Once it's filled in, take off the WIP tag (`wip` in `src/games/arknights.ts`).
- **Split up `PurchaseForm.tsx` when next working on it** *(added 2026-12-19)*. 883 lines, nearly one function. (`PullHistoryView.tsx` is done.)
  - Notes: not a project of its own; do it alongside a change there.
- **Genshin weapon banner: use its real rules (Epitomized Path)** *(added 2026-12-20)*. It's more than a 75/25. Let the user say which weapon they've charted a course for, and change or cancel it partway through a banner. Make the "Won 75/25" type tags say what really happened: got a standard weapon, got a limited one without a Fate Point, or got the charted one for certain.
  - Rules, confirmed on the wiki 2026-12-20 (`Weapon Event Wish`):
    - A 5★ is one of the two limited weapons 75% of the time, split evenly between them (the even split is from community data).
    - With a course charted, any 5★ that isn't the charted weapon (standard or the other limited one) gives 1 Fate Point, and then the next 5★ is the charted weapon for certain.
    - Getting the charted weapon, changing or cancelling the course, or the banner ending all reset Fate Points to 0. With no course charted, none are earned.
    - Separately, after a standard weapon the next 5★ is certain to be a limited one. This does carry over to the next banner. So after losing to a standard and then cancelling or re-charting, or on the next banner, it's a sure limited weapon with a 50/50 between the two.
  - Older banners, confirmed on the wiki 2026-12-20 (its change history, and the page as it was in April 2024): version 5.0 (banners from 2024-08-28) cut the Fate Points needed from 2 to 1, and nothing else changed. Before that the charted weapon was certain only on the third 5★: it took two 5★s that weren't it. The 75/25, the limited-after-a-standard guarantee and its carry-over, and the resets were the same. So a standard first still made the second a sure limited weapon, 50/50 between the two. Epitomized Path itself came in version 2.0; before that there was none. Use the rule for the banner's start date.
  - Notes: today it's a plain `rateUp: 0.75, guarantee: true` (`hoyo.ts`), either weapon counts as the win, and `startGuaranteed` is already the carry-over rule. Make it a setting on the banner type, for Genshin's weapon banner only. The course can change mid-banner, so store it with the pull number it applies from; that's a stored data format change (see CLAUDE.md). Banners with no course recorded must keep working and shouldn't guess. Also affects the pity card ("featured certain within N" should mean the charted weapon), Stats, and the starting-guarantee fixes.
- **New 4★s: add them to the filler's pool and ask about them again** *(added 2026-12-20, not urgent)*. When a banner brings a brand-new 4★, the app should pick it up, and the maxed-units link next to "Fill unlogged pulls" should draw attention again until that 4★ is maxed.
  - Notes: new banners and 4★s arrive by themselves now (the daily banner job: `items`, and `midPool` from the banner after its debut). The link is always there, but nothing marks a new unit: a featured 4★ the user hasn't answered about just sits unticked in the dialog, and "(more needed)" only shows when fewer than 6 maxed ones are known. Leaving a unit unticked counts as an answer, so "new since the user last saved the dialog" has to be remembered (e.g. the names shown then). Once the history knows its level it's no longer asked about, and at the highest level it counts as maxed by itself.
- **Automatic banner updates: what's left** *(added 2026-12-24)*. All six games update themselves every day, art included ([docs/BANNERS.md](docs/BANNERS.md)). Left: the loose ends below.
  - Sources researched 2026-12-24, all six games: see "Keeping versions and banners up to date" in [docs/REFERENCES.md](docs/REFERENCES.md).
  - **Decided (user, 2026-12-24):**
    - Goal: fully automatic, on a GitHub schedule. Another way only where GitHub can't fetch something.
    - America (NA) dates wherever servers differ. Several regions maybe later, if the app goes public.
    - "Until the version update" means the end date is the next patch day.
    - Estimated and unknown dates are shown, marked as such, during development. Later: polish so there are none left.
    - Unofficial sources are fine where they work and are better.
  - Notes, known loose ends: Endfield's Moongleam and Casual Roamer have no end date until their third Chartered banner is known; the updater fills it in. Casual Roamer starts Nov 25 in the list but Nov 24 in America; a saved run is matched by its start date, so changing it needs care. HI3's dates that come only from a fan site are estimates too, but aren't marked. HI3's Senadina rerun in 9.1 starts Nov 20 in the list but Nov 19 per HoYo; same care with changing it. Fest of Brilliance (May, a pick-your-operator banner) isn't listed.
- **Banner art: a good placeholder for each game and banner type** *(added 2027-01-01)*. For when a banner's art isn't there at launch. The card is plain then, and looks out of place between the others. Come up with something for every kind:
  - Genshin, HSR, ZZZ: characters; weapons, Light Cones and W-Engines; the standard banner; and the special ones (HSR's Fate collab, ZZZ's Rescreening and Reverberation).
  - HI3: battlesuits, equipment (weapon and stigmata), AstralOps, ascension and armament.
  - Endfield: Chartered banners, reruns, weapon issues, standard. Arknights: each of its kinds (events, limited, standard, kernel and so on).
  - Notes: when art is late and why: "Will the art be there at launch?" in [docs/BANNERS.md](docs/BANNERS.md). To settle first: one picture per game and kind that's always in the app, or something made from what's known by then (the character's or weapon's own picture, like HSR's Light Cones get now). It should give way to the real art once that's there, which the updater doesn't do yet: it skips banners that have a picture. Also worth a look then: HI3's job more often than daily, and reporting missing art sooner than after 4 days.
- **HI3 banner rates for the auto-fill: check them and probably update them** *(added 2026-12-24, for some point in the future)*. They're quite different from the other HoYo games, so probably not accurate right now.
  - Notes: HI3 has no rates in the app yet (no `rates` on its banner types, an empty `filler` list), so "Fill unlogged pulls" isn't offered there. It needs those plus filler items (3★ gear, materials) and, for Battlesuit Supply, the banner's four A-ranks. The wiki's `Battlesuit Supply` and `Equipment Supply` pages have detailed rates (e.g. A-rank card 16.144%, featured weapon 2.487%, each featured stigma 4.862%), marked as needing accuracy checks. No text source for the four A-ranks was found (checked the wiki, Marisa's calendar and HoYo's posts); the game shows them on the banner.
- **Arknights events: revisit Stationary Security Service once its reset is checked in game** *(added 2026-12-26)*. The user will check how long it runs. If it turns out to be every two weeks, move it out of the seasonal section.
  - Notes: the app says monthly, on the 16th. Monthly is from the wiki's changelog (since July 2023); the day is taken from its seasons, which change on the 16th. It's one line in `src/games/events/arknights.ts`.
- **More detailed events tracker on the game pages (reminders and so on)** *(added 2026-12-24)*. See "Events and end game" under "Later" in [PLAN.md](PLAN.md).
- **Limited-time purchase offers: show them somewhere outside the Events tab** *(added 2026-12-25, fairly low priority)*. For things that don't belong in the Events tab: outfit discounts, cosmetics, and anything else tied to real money or premium currency that's only available for a limited time.
  - Undecided (user): either a collapsible section on the spending summary page, or a new section for purchase-related events and bonuses, placed after the Events tab.
  - Notes: outfit sales are hidden by the events updater today, so it would need to keep them (sources and tags are in [docs/EVENTS.md](docs/EVENTS.md)). The Events tab already has a "Spending rewards" section (top-up and pull-count events); decide whether that stays there or moves too.
- **Outfit gacha as a special banner category** *(added 2026-12-25)*. Some outfits are won by drawing, like HSR's Aha outfit in 4.7 (Phantasia Showstage). That's a form of gacha, so it belongs with the banners. HI3 needs it too: it has outfit gachas.
  - Notes: Phantasia Showstage has 8 rewards without repeats, the first draw is free, and later draws cost Fashion Invites, so a full clear has a fixed price. Neither pity nor the 50/50 applies. The Events tab hides these ("Cosmic Aesthetics" in `scripts/events/hsr.ts`). Read [docs/PULL-TRACKER.md](docs/PULL-TRACKER.md) first.
- **HSR 5.0: check the switch from Pure Fiction to Isee's Odyssey** *(added 2026-12-25, due about 2027-02-01)*. The Events tab already switches on 2027-02-22, going by HoYoverse's preview.
  - Notes: when 5.0's patch notes are out, run `node scripts/events/update.ts` and see that both modes' rounds were read into `hsr-rounds.json`.
- **Endfield 2.X: decide where Shattered Protocol goes in the Events tab** *(added 2026-12-25, due when 2.X is out)*. A new permanent end game mode that looks like the HoYo games' seasonal ones: a TFT-style shop like Currency Wars, roguelike combat, lots of buffs, its own team building, made to be replayed. Tentatively seasonal content. Not known yet: whether it has a weekly grind, or a one-time set of rewards and is otherwise just for fun. Revisit once the details are out.
  - Notes: Endfield has no seasonal section yet; add it to `src/games/events/endfield.ts` (and a weekly row if it has one). The daily job opens a GitHub issue when the patch notes first mention the mode; that check is at the end of `endfieldNotes` in `scripts/events/endfield.ts`, to be replaced by the rule.
  - Also check then: Delver of the Cryptic's replacement should show under limited events, like Delver did.
- **Build mobile support** *(added 2026-12-26, very low priority: only matters if the app is opened up for public use)*. When listing the to-dos, give only this title, not the details below.
  - Research how professional mobile apps make swiping between screens feel good and responsive (speed ramping and other tricks, not one fixed speed), then improve ours. It works well, but is a touch slow.
  - Polish the mobile UI.
  - Investigate whether a user can easily sync between phone and PC without logging in or sending data to a server.
  - Notes: the swipe is in `src/ui/switchGames.ts`: a fixed 150 ms out and 220 ms in, whatever the finger's speed. Things to look into: carrying on at the finger's speed, spring motion, and showing the next game beside the current one while dragging. For sync: a direct connection between the two devices (WebRTC, paired with a QR code), or passing a backup file across. "Cloud sync" in [PLAN.md](PLAN.md) phase 8 is the version with a server.
- **Recruitment helper: react faster when the timer changes** *(added 2026-12-26, for a polishing session)*. It takes up to about 2 seconds, which feels laggy. See if there's better tech for dealing with the dust particles that doesn't need a delay; it may be useful for future utilities too. (Picking tags is already quick.)
  - Notes: the timer is read once a second, and a new time has to be read twice in a row (`nextTimer`), because dust still spoils about 1 reading in 75. To try: compare the digits with saved shapes instead of reading text, or combine a few pictures taken quickly, since the dust moves and the digits don't.
- **Medium priority: quick links bar with favorite tabs** *(added 2026-12-26)*. The site's features have grown a lot, so let the user favorite certain tabs from certain games into a quick links bar. It matters even more if the utilities expand across more games, like the Arknights recruitment helper: users can then pin the tools they use most often.
  - Notes: the sidebar already has small icons under each game, also called quick links in the code, but they're a fixed set for everyone (`quick` in `src/games/tabs.ts`, drawn in `src/ui/Layout.tsx`). To decide when building: whether the new bar replaces those or sits beside them, where it goes on narrow screens, and whether a single tool inside the Utilities tab can be pinned or only the tab.
- **Log units that don't come from pulls, in every game** *(added 2026-12-27)*. Freebies, selector boxes and the like. Arknights has it for recruitment: a button on the Pull tracker, pick the unit, and it's an entry of its own.
  - Notes: built to extend (`outside` on a banner type, `src/ui/OutsideUnit.tsx`; see [docs/PULL-TRACKER.md](docs/PULL-TRACKER.md)). To decide: which sources each game gets (event gifts, selectors, shop exchanges) and whether they share one "Other" tab; whether Arknights' recruitment joins it; a list to pick from (any top-rarity unit, not a fixed list like recruitment's); weapons and lower rarities; HI3's Pull tracker, which has kinds instead of tabs.
- **Overview's Events view: say what an event is in its tooltip** *(added 2026-12-27)*. Not every name is descriptive, and not everyone memorizes all the event names.
  - Notes: the tooltip shows at once and has the kind of event, the reward if known and the dates (`src/ui/EventTip.tsx`). Missing: a short description, which the updater doesn't save yet; the wiki pages it reads may have one. Many events have no reward saved either.
- **Loadouts: instructions page, possibly with a video demo** *(added 2026-12-27)*. Detailed, for people who have never seen a tool like this: how it works and how to use it for the best results.
  - Notes: plan the contents with the user first. The overlay is part of the steps: it needs the game in borderless, and has to be dragged into place the first time. No account number or personal data in pictures or video.
- **Loadouts: suggest saved artifacts that suit the character when swapping** *(added 2026-12-27)*. It has to understand which main stats and substats the character wants, otherwise it's useless or looks unpolished, like recommending a healing bonus circlet to a DPS.
  - Notes: until then, saved artifacts are a plain, folded list. What's missing is a reliable, readable source for every character's stats; what was checked is under "Later" in [docs/LOADOUTS.md](docs/LOADOUTS.md).
  - The recommended substats the app now reads off the screen could help with this. They say nothing about main stats.
- **Revisit the order of the sections and the app's priorities, including some global design decisions** *(added 2026-12-27)*. The app started as spending and budget sheets turned into a web app that's easier to use. It now has many other features and tools that would probably be more popular if it ever launches publicly, so we might want to make those the priority, instead of the spending summary being the default main page.
  - Notes: a design discussion first; what's decided goes in [PLAN.md](PLAN.md). Today the Overview opens on Spending, with Events as its second view, and every game opens on Summary, its first tab. The tabs' order and the Overview's views are in `src/games/tabs.ts`. To decide: what the main page shows, each game's first tab and the order of the rest, and whether users can choose their own start page. The app's name and descriptions may need another look too. Addresses without a view or tab mean Spending and Summary, so changing the defaults changes what old bookmarks open. Goes together with the quick links bar above, and is best settled before a public launch or the mobile polish.
- **Loadouts: the character's full stats with a build equipped** *(added 2026-12-27)*. See if we can fetch character stats. If so, clicking into a build opens a hovering window with the full character attributes as if that build were equipped.
  - Needs a way to set the character's weapon. Likely one setting per character for all their builds, picked in the app, not captured as part of the build.
  - Notes: start with finding a source for base stats and weapons that the daily gear job can read; not looked into yet. To decide: which character level, weapon level and refinement to assume or ask for, whether talents and constellations count, and how to handle set and weapon bonuses that only apply in some situations (the game's own attributes page is a good thing to compare with). Clicking a piece already means swap, so opening the window needs its own spot or button. The weapon is new stored data: needs a database version and backup format.
  - Notes: keep it near what the game's attributes page shows, not an optimizer's level of detail ("Level of detail" in [docs/LOADOUTS.md](docs/LOADOUTS.md)).
- **Import pull history from a file or the game's own records, for games that support it** *(added 2026-12-28, for later)*. So users can upload their history instead of logging every pull by hand. This is step 4.7 in [PLAN.md](PLAN.md); needs a design discussion first.
  - Notes: Arknights (global) has an official history since January 2026, through Yostar's Account Center. How to read it, what it returns and its limits: "Headhunting history" under Arknights in [docs/REFERENCES.md](docs/REFERENCES.md). The other games' sources aren't researched yet.
  - Notes: our site can't fetch it by itself (Yostar's server doesn't let other sites read it, and we have no server of our own). So the user saves the file from Yostar's page and gives it to the app. A relay server would do it in one click, as other trackers do, but it would handle people's sign-ins.
  - Notes: to work out: telling apart free pulls and the operator given at 300, the pity before the first record, merging with pulls already logged by hand, and a reminder to import again before the 90 days run out.
- **Pull savings: useful planning odds on the pity cards, in the other games too** *(added 2026-12-28, for later; Arknights comes first, on its own)*. Show percentages that help with planning, like the chance of the featured unit with the pulls you have. Games with a fixed worst case can keep showing it next to them. The other games' cards work fine as they are, so no rush.
  - Asked for: both the expected number of pulls and the worst case.
  - Notes: today those cards only show the worst case (`toFeatured` in `src/calc/standing.ts`). The odds need each banner type's chance per pull (base rate, where it starts rising and by how much); the settings only have the soft pity's start, so find sources for the rest. Reuse Arknights' calculation (`src/calc/odds.ts`, `src/ui/PullOdds.tsx`): it still needs the guarantee after a lost 50/50.
- **Custom events: weekly progress, and whatever else the listed events can do** *(added 2026-12-28)*. An own event with a number of phases, that tracks weekly progress and ends when it's done, like Genshin's Secret Tsarist Assignment.
  - From now on, anything new built to track or show an event is also noted here as something to try to add to the custom event form.
  - Notes: how the listed ones work is under "One task a week" in [docs/EVENTS.md](docs/EVENTS.md). Own events go by their id instead of their name, and can repeat every so many days, not only weekly. Decide what happens to a finished one: hidden entries can't be edited or deleted today.
- **Past content that doesn't expire, in the other games** *(added 2026-12-28)*. Genshin's Events tab has an "Older content" panel, with weekly tasks to add to the tracker. Other games probably have content like it too. Default stays: the user is up to date.
  - Notes: the list and the counting work for any game with `parts` on a reset; only Genshin has any, and its updater rules are its own. It only covers things with one task a week, not one-time events that stay open. To find out: which content each game has.
- **Pull tracker: wider than now, if it's ever needed** *(added 2026-12-28, not needed yet: leave it as is until there are width problems)*. The page could grow with the window if all banner art fades out completely by its left edge. Then the picture can stay right aligned and just shift over in a wider box, without a hard cut on its left.
  - Notes: today the page stops at 60rem (`.pull-history` in `src/index.css`) and the art always fills the box (`.session.art::before`). For this: a fixed size for the art, and a fade on its left edge instead of only the shade over it, in the CSS or in the saved pictures.
- **Overview cards: let the user choose the art** *(added 2026-12-28)*. Several pictures per game to pick from, instead of the one fixed picture. First think through which kinds of options suit each game, rather than grabbing random art. Also consider letting users save and use their own images, as long as they're large enough to fill the card.
  - For HI3, the picture of Mei as Herrscher of Thunder becomes the Mei option.
  - Notes: over 40 candidates are saved in `private/overview-art/` (only on the user's PC), with sources in its `index.json`. One picture per game is in `src/games/cardart.ts`, made by `scripts/art/overview-art.py`, which tones down bright pictures so the text stays readable; the user's own images would need the same done in the browser, and a place in the database and backups (pictures make backups much larger). See "Art behind the cards" in [docs/OVERVIEW.md](docs/OVERVIEW.md).
- **Dailies checklist for each game** *(added 2026-12-29)*. Part of the Events tab and the Overview, but less automated than the events there.
  - Optional, turned on per game.
  - The user curates the list: picks from suggestions, adds their own tasks, and puts them in the order they do their dailies. Tasks can be suggested from what the updaters find about the game, but they're never more than suggestions.
  - When it's on, the checklist shows every day at the top of the Events tab and of the game's Overview card.
  - Clicking it opens a hovering window with the tasks in the user's order, as a reminder while going through them.
  - Each task can be marked done, and there's a "mark all as done". Expected typical use: open on a second monitor so nothing gets missed while flying through dailies in about 5 minutes, not ticking off each task. So "mark all as done" matters most.
  - Once everything is done, it's hidden for the rest of the day.
  - Notes: a bigger feature, so go through the design with the user first.
  - Agreed (user, 2026-12-29): "day" means the game's own day, which starts over at 04:00 server time, not midnight. The resets in `src/games/events/` already count that way.
  - Agreed (user, 2026-12-29): the hovering window is a small window of its own that stays on top of other apps, with a box on the page where the browser can't do that. `src/lib/floating.ts` does the first for loadouts; Chromium only, and one at a time.
  - Notes: to decide: whether a task can be for certain days only (weekly tasks, or an event's dailies while it runs), and how to bring back a list marked done by mistake.
  - Agreed (user, 2026-12-29): suggestions start from a short list per game, written by hand, since the updaters look for events, not dailies.
  - Notes: the lists and the setting should be in backups.
- **Loadouts: Imaginarium Theater helper** *(added 2026-12-30)*. Keeps track of all the gear moved around to set up an Imaginarium Theater run, and helps put it back afterwards. Separate from saving and equipping builds.
  - Why: the mode takes 32 characters from a set of 3 elements. Getting workable builds on all of them at once often means taking random artifacts and weapons from characters who can't be used, which is a huge headache to keep track of.
  - While setting up: screen sharing runs the whole time, and the app logs every weapon and artifact move, also when something is moved several times.
  - When done: a clean list of where every item started and who has it now.
  - After the run: it helps put everything back where it was.
  - Expected to be a moderate feature to plan (user): it reuses a lot of what's there, in a different way. Go through the design with the user first.
  - Notes, what can be reused: sharing, the overlay, the reader, and noticing that a piece was put on (the button turning to "Remove"). Putting things back is close to equipping a build. See [docs/LOADOUTS.md](docs/LOADOUTS.md).
  - Notes, what's new:
    - Weapons aren't read at all today. Several copies of the same weapon can look identical, so telling them apart needs thought.
    - The game never shows whose screen is open, only who wears the selected item. The log needs a sure way to know who an item went to.
  - Decided (user, 2026-12-30): only fully leveled artifacts, as for builds. It's for end game players, and what they borrow are the best pieces of characters who can't be used.
  - How the game does it (user, 2026-12-30): taking an artifact or weapon from someone trades the two, so they get the one that was in that slot. If the slot was empty, they get nothing. So one click can move two items, and the log needs both.
  - Notes, to work out: what to do about a move the app missed, and keeping the log through a page reload, since the run comes between setting up and putting back.
- **Medium priority: Endfield utility that recommends which alluvium to farm for a weapon's essence** *(added 2026-12-31, medium complexity)*.
  - The user enters the stats they need, or picks the weapon to farm for.
  - It finds the alluviums that offer those stats.
  - It shows which other weapons can be farmed at the same time from those alluviums with the same stat filters, with the most efficient results first.
  - Weapons can be marked as done, so they're left out.
  - A region preference, for example when Wuling's engraving tickets are short and Valley IV's are plentiful.
  - Next patch's weapons should be in it right after they're revealed, so people can start farming early. The livestream always shows the essence stats of the new signature and battle pass weapons. Try to find a source that adds them immediately.
  - Others that do this: https://datafield.cc/weapons?view=compact and https://endfieldtools.dev/weapon-essence-solver/. All the ones found so far either have a really bad UI or update too slowly to farm ahead for the next patch. When building it, discuss with the user why that is and what ours has to do differently.
  - Notes: goes on the Utilities tab, which Endfield doesn't have yet ([docs/UTILITIES.md](docs/UTILITIES.md)). The app has no essence or alluvium data so far: it needs each weapon's essence stats, and each alluvium's stats and region. Neither the two sites above nor other sources have been looked at yet; the ones already used for Endfield are in [docs/REFERENCES.md](docs/REFERENCES.md).
  - Notes, to work out: what "efficient" means for the order (number of unfinished weapons covered, or the chance of a useful essence), and typing in a revealed weapon's stats by hand as a fallback when no source is fast enough.
  - Notes: weapons marked as done and the region preference should be in backups.
- **Farming planner for building characters, for every game that needs one** *(added 2026-12-31, a long-term idea to consider)*. See "Character building" under "Later" in [PLAN.md](PLAN.md).
- **Loadouts: a setting for the suggested build names** *(added 2026-12-31, not now)*. Shows the name the app suggests for each artifact set, and lets the user replace individual ones with their own.
  - Notes: the app's names are `short` in `src/games/gear/genshin-sets.json`, used by `suggestBuildName` (`src/calc/setnames.ts`). Store only the user's own ones, per game, so later changes to the rest still arrive; they should be in backups. Where it goes depends on the next entry.
- **Loadouts: sounds from each game, maybe customizable** *(added 2027-01-01, an idea for later)*. All games share the same generic sounds for now, and that stays so until this is done.
  - Notes: sounds taken from a game are its maker's work and the repo is public, so check what's allowed first. The player's own sound files would be stored in the browser, like "own pictures" for custom sets.
- **Rethink where settings go** *(added 2026-12-31)*. The app has many features across many games by now. Revisit the global settings and decide how to present settings best: one global page shouldn't get too large to use, but settings also shouldn't be scattered all over the site.
  - Notes: a design discussion with the user first. Start with a list of every setting there is and where it is now: "Backups & settings", each game's "Prices & settings", and switches inside features.
- **Check the icons and buttons on the whole site** *(added 2027-01-02)*. A full pass with the new checker, for anything that sits too low, too high or off center.
  - Notes: `scripts/ui/align-check.js`, how is in the file. Genshin's Loadouts is done. The other pages had a first pass on 2027-01-02 and the clear cases were fixed (+, ←, the game keys, help buttons). Not measured yet: the purchase form, the live pull logger, other windows that open on top, the overlay, ZZZ's builds, shared pages.
- **Loadouts: good substats for the Traveler's other elements** *(added 2026-12-29, ultra low priority: keep it at the bottom and don't bring it up)*. ATK and CRIT count as good for every element now, which is right for Cryo and Pyro. Check what the others want.
  - Notes: `goodSubstats` in `src/games/gear/genshin.ts`, one list for all elements today.
