# Events tab: design

Status: built for Genshin, ZZZ, HSR and Endfield 2026-12-25, Arknights and HI3 2026-12-26. A daily GitHub job (`.github/workflows/events.yml`) fetches the
events, sorts them by fixed rules and saves a list the app shows. Nothing in it needs a person or an AI.

- `scripts/events/`: `update.ts` fetches (three to ten requests a day per game), `parse.ts` has the shared parts and Genshin's rules, `zzz.ts` ZZZ's, `hsr.ts` HSR's, `endfield.ts` Endfield's, `arknights.ts` Arknights', `hi3.ts` HI3's, `notes.ts` reads HoYo's patch notes. By hand: `node scripts/events/update.ts`, with game ids after it for only those games
- `src/games/events/<game>.json`: the saved list, written by the job; don't edit it. `<game>.ts` next to it: section names and order, resets on a fixed cycle, credits
- `src/calc/events.ts`: upcoming, live, ending soon (last 3 days, orange), last day (red), order. Live ones in their last 7 days are vivid green (`endsThisWeek` in `eventcards.ts`), here and on the Overview; done rows are muted, with a greyish green, so the two aren't mixed up. Worked out from the viewer's clock, so it needs no job
- `src/calc/eventcards.ts`, `src/ui/OverviewEvents.tsx`: the Overview's Events view ("On the Overview" below)
- `src/calc/customevents.ts`, `src/ui/CustomEventForm.tsx`, `src/ui/DuplicateNotice.tsx`: the user's own entries ("The user's own entries" below)
- `src/ui/EventsView.tsx`: the tab. Sections with nothing in them are hidden, in every game
- An event whose shop closes later has a `shop` (name, end). The row says until when it's open; once the event is over it stays, counting down to the shop's end. The updater keeps it into the next patch (`isOver`, `keepOld`).

The job only saves and redeploys when something changed; an event merely finishing doesn't count. Daily
because web events can be announced mid-patch and dates get corrected. If a game's wiki can't be read, that game's
last list stays, the others still update, and the job fails.

## Main story (every game, decided 2026-12-26)

The patch's story quest has its own section at the top of the tab, and is always the first row of the game's Overview card
until it's marked done. The point is keeping up with the game, even where the rewards are permanent.

| Game | What counts | Until |
|---|---|---|
| Genshin | Events with `group` Archon Quest: bonus Primogems for finishing in time. The wiki's end can be wrong, the notice's wins | the bonus ends |
| HSR | Patch notes, "New Story": the Trailblaze Missions, or the Trailblaze Continuances if there's no Mission | the patch ends |
| ZZZ | Patch notes: `Main Story Season X Chapter Y "Name"` | the patch ends |
| Endfield | Patch notes: "Main Missions" (the last process) and every Narrative event. A patch without main missions has a side story in that role, hours long and leading through the new map (1.5, 1.7). If a patch has both, both are listed | the patch ends |
| HI3 | Chapters: "Debut" pages on the wiki, "Main Story" and "Story Event" in the notes. They mostly open 1 to 3 weeks into the patch; until the date is known it's "Date not announced", so not on the Overview yet | its limited missions end |
| Arknights | Main story chapters. Side stories stay under "Story events" | the event ends |

- `stays`: the quest is permanent and `end` is only the patch's. The tab then says "Patch ends in", and it doesn't count as a limited event in the text on top or on the Spending cards.
- An unfinished quest goes when the next patch's takes over.
- All share the series "Main story", so "Always" ignores the later ones too. No pin button: it's always shown.
- The job reports it when HSR's, ZZZ's or Endfield's notes have no story. Checked on the notes of HSR 4.2 to 4.8, ZZZ 3.0 to 3.4 and Endfield 1.1 to 1.7: each has one.

## One task a week

Genshin's Secret Tsarist Assignment, Columbina's Selenic Chronicles before it, and Cycle Training: tasks open one a week, in parts of six, and never expire. Someone who misses a week is a task behind until they catch up after the last one. Not the same as phases (Operation Bagel), which the user sets freely and which don't make the row go away.

- `src/games/events/genshin-tasks.json`: the series and their parts, written by the job; hand fixes are kept. `taskProgress` and `taskSeries` in `events.ts` do the counting, `src/ui/TaskBoxes.tsx` and `OlderContent.tsx` show it, `scripts/events/tasks.ts` finds new ones.
- **The done marks are the count:** each week marked done is one task, and undoing it takes that back, from the Events tab and the Overview alike.
- **Where it counts from** is what the user said (`taskPlaces` setting: the task that was theirs in a given week). Marks from before that don't count. If they never said, they're taken to have kept up until their first mark, and the row says "Assumes you're up to date".
- The row has a box per task. Only this week's can be ticked, same as Done. The Overview has the count in the tooltip.
- **The gear turns on editing, in place.** It's a small icon after the name, not a button among the others: most people never need it, or once. Pick the part and click the last task that's done. Meanwhile the gear is a filled Save button in the same spot (a bare check mark looked like "finished"). A click anywhere outside the row saves too, and does nothing else: the rest of the page can't be used while editing, so no other event gets marked by accident. Escape closes without saving. The row's other buttons are hidden, as their Done is about the week. The same pattern is meant for other rows that get settings. `correctCount` works out the rest: a lower count means there's something to do this week; a higher one leaves this week as it was, unless it includes a task that only opened this week.
- Once the last task is done, the row stays until the reset, then goes. A new part brings it back by itself.
- **Older content** is a panel of its own, behind a button at the top of the tab, as it isn't important enough for the page itself. It logs what isn't current anymore but can still be played: every series whose last task opened in an earlier week, or that the user is done with. "Track" asks how far they are and puts it on the weekly list. The default stays that the user is up to date. No button in games without any.
- All go by the Monday reset. Selenic Chronicles really opens its next task 7 daily resets after the last one was done, so its row can come back a few days early; it says so. Timing it from the click on Done was left out on purpose: it isn't current, and newer series use the weekly reset.

**Finding new ones** (Genshin, checked with the notes of Luna II to 7.3: it finds all three series' parts from 7.0 on, and Columbina's Parts II and III once her series is known)
- New parts: the patch notes name them, `Secret Tsarist Assignment: Part III`, or by the short name (`cardName`). Added without a check.
- New series: the sentence "Each week, you can … accept new X", with the name in quotes shortly before it. In the notes of 1.2 to 7.3 only 7.0 and 7.1 have it, and both are right. Columbina's didn't ("from time to time"), so a series can still be missed. It's added at once and gets `check`, which lists it in the GitHub issue until that's taken out.
- The number of tasks isn't in the notes: six (`guess`, and the row says it isn't confirmed) until the wiki's `page` has the part's whole table. A new series has no `page` until it's checked.

## Sections, in display order (Genshin; ZZZ's are further down)

1. **In-game limited events**
2. **End game resets**: Stygian Onslaught, Spiral Abyss, Imaginarium Theater
3. **Bonus rewards for resin**: Overflowing Favor and the like, and Stygian Onslaught's Disturbance Outbreak
4. **Long-term bonus rewards**: exploration rewards, usually 2+ patches, and pick-a-free-5★ events
5. **Web events**: main ones first, returnee/invite ones after them as low priority

Not shown: wish banners and their test runs, battle pass, To Temper Thyself and Journey Far, Genius
Invokation, community/HoYoLAB/social media events, Miliastra Wonderland, outfit sales, mail gifts.

## Sources

| What | Source |
| --- | --- |
| Events, upcoming ones included | fandom `Event` page for the list, then each event page's `{{Event}}` box: `type`, `group`, `time_start`, `time_end`, time zone offsets, Primogems |
| Cross-check of end dates, patch end | Official in-game notice board (only events that started or are about to) |
| Spiral Abyss, Imaginarium Theater | No source needed: the 16th and the 1st of each month, 04:00 server time |

GitHub's servers can read all of these (tested 2026-12-25, 3 rounds; the HSR and ZZZ wikis and notice
boards too). Fallback if the wiki ever refuses them: it lets the app read it directly from the browser.

The official event calendar is only a picture, so it isn't used.

## Sorting rules (first match wins)

1. Hidden: `group` is Battle Pass, Miliastra Pass, Miliastra Wonderland, Test Run, The Forge Realm's Temper, Heated Battle Mode, To Temper Thyself and Journey Far, Submission, Repertoire of Myriad Melodies Update, Sub (part of another event), Indefinite, Discount (outfit sales) or Mail; or "Miliastra" in the name or `group2`; or the end is "none" (permanent). An end that is just missing shows as not known.
2. `type` Web: hidden if `group` is Login (HoYoLAB check-in) or the page is about social media posts (or links to `belugacpn.jp`); returnee if it mentions returning Travelers, inviting and a prize draw; otherwise a main web event.
3. `group` Stygian Onslaught: end game. `group` Archon Quest: main story.
4. `group` Exploration Mission or Anniversary 5-Star Character Selection: long-term. Except pick-a-5★ events whose Requirements ask for a new registration: those reruns are for new accounts only, so hidden.
5. Name starts with Overflowing or Ley Line Overflow: resin.
6. `group` empty, Flagship, Co-Op, Kamera or Login (e.g. Rainbow's End): in-game limited.
7. A `group` not listed here: shown under in-game limited, and reported in a GitHub issue so a rule can be added.

Tried on the 154 wiki event pages from September 2025 on: 143 matched a rule. The other 11 were
login gifts (5), pick-a-5★ (4), a discount and a mail gift. One web event, "Miliastra Wonderland:
Moments to Treasure", got through as a main one, which is why rule 1 also checks the name. The pages were read as
they are now; a page for a new event can be thinner, so its section can change after a day or two.

## Dates

- The notice board gives moments that are the same worldwide (the patch's end) in Asia's, Europe's or America's time, at random per request. So differences of up to 13 hours are ignored, and only the day of the patch's end is used.
- Resin bonuses start at the daily reset, 04:00: the wiki's box said 10:00 for one whose own text said 04:00.
- Stygian Onslaught always ends with the patch, whatever the wiki says (it had Jan 16 for 7.3; the notice and calendar say Jan 26).
- Disturbance Outbreak is the first 10 days of Stygian Onslaught, when resin spent on its bosses gives extra artifacts. It's a row of its own under resin, not part of Stygian's, as it's about spending resin. It has no wiki page: its dates are in the text of Stygian's (10 days on all 14 so far), and without them the job counts 10 days from the start.
- For others, the notice board's end beats the wiki's when they differ, and the job's log says so.
- In-game times are server time: America. Web events give their own zone, usually UTC+8, and are converted.

## Done and ignored

Marks are kept per game in the `eventMarks` setting (so they're in backups). Done events turn green,
ignored ones are dimmed. Neither moves: the list stays chronological. Both can be undone. Upcoming events can only be ignored.
In the end game section, the time left of a done mode still turns orange, then red, as for events that aren't done: there the reset means a new round, so it still matters.

- A mark belongs to one run of an event: same name, start within a week, so a corrected date keeps it and a returning event starts fresh.
- What resets: done and ignored both last until the reset.
- Content with one task a week counts its done weeks: "One task a week" above.
- An ignored event offers **Always**: from then on every later run or reset starts ignored, until undone. It goes by the event's name, or its `series` where names change or several rows belong together (Stygian Onslaught, Return to Ridu, a side mode's two rows).
- **A shop that outlasts its event has its own mark** (`shop` on the mark): done with the event doesn't mean done buying. The shop gets a row of its own only once the event is marked done or over, and it stays until it's marked too; a done event stays where it is. The shop's row goes in the shops section in games that have one (Arknights, HI3), otherwise in the event's. In Arknights it has a "Story" tag there (`shopTag`). Ignoring the event covers the shop.

## The user's own entries

"+ Add your own" on the tab tracks something the list doesn't have: a name, a subtitle, when it ends, a category, and whether it's on the Overview (yes unless changed). Kept per game in the `customEvents` setting, so they're in backups and the daily job can't touch them.

- `withCustom` puts them among the game's events. Everything that shows events has to start from its result, not from `game.events`.
- Without a category they go in a "Custom" section right after limited events. With one they're sorted in there with a "Custom" tag; in sections ordered by importance they go last.
- **Repeats:** every so many days, every month (server's clock, a missing 31st is the month's last day), every new patch, or whenever an event does. Patches come from `versions.ts` at the game's `patchTime`; an estimated end says "about". Games without versions don't offer it.
- **Ends with the patch** (`untilPatch`, the version; one-time entries only): follows the patch, so a date that's announced or changed later is picked up. The end is the next version's start in `versions.ts`, else the end of the patch's main story (`stays`, from the official notes), else an estimate ("about"). Once an estimate has passed, the entry stays without an end until the next version is in the list. "Every new patch" uses the same dates.
- **Part of an event** (`link`), repeating or not: for an extra task inside an event, marked done separately. Shown right under it and indented, always in its category, whatever its own end. The event is found again by its `series` if it has one, else by name.
  - Not repeating: for that run only. It ends with the event unless it has an earlier end of its own. If the event drops off the list early, the entry goes on by itself until then.
  - "When an event does": has the event's times every run, and is hidden while the event is away. The form offers events that usually come back (`likelyToReturn`: resets, series, and the end game, weekly, seasonal and stamina sections); "Show other events…" at the end of the dropdown adds the rest, since the guess can be wrong.
  - Other repeats run on their own time, but only while the event does.
- Repeats shorter than a week turn orange and red later (a quarter and a twelfth of the round), or a daily one would always be red.
- Marks go by the entry's id, not its name, and by round. There's no Ignore: Edit has Delete instead, with undo.
- One-time entries are cleared out 30 days after their end, the next time any entry is saved.

**On the Overview**, an entry that's part of an event follows the rules for that event below, unless set to always or never. It has its own Done, so it stays when the event is done; ignoring the event hides it too. For the others (and "always"), "yes" beats the section's rules below: shown for as long as it runs, never cut off or folded. Untagged ones get their own part under limited events. Only ones tagged as limited events or challenge modes count in the text on top and the Spending cards' warnings. ✕ turns the entry's Overview switch off; it stays on the tab.

**Duplicates:** when the list has something that looks like an entry, a notice on every page asks to merge or keep both.
- Same name (capitals, accents and punctuation don't count): asked if the times overlap. Close names (a typo, part of the listed name, most words the same): only if the ends are within 3 days too.
- A longer name than the listed one isn't a match: "Spiral Abyss floor 12" is a task of its own. Entries that are part of an event are never asked about, nor ones like an ignored event.
- Merging keeps the listed event and its dates, with the user's subtitle, a "yes" for the Overview and a done mark. The entry stays saved (`merged`), so Unmerge brings it back, and so does the event vanishing from the list before its end.
- Keep both and Unmerge are remembered (`separate`).

## On the Overview

The Overview's Events view (`/?view=events`) has a card per game with what still takes the user's time. Rules in `src/calc/eventcards.ts`, drawn by `src/ui/OverviewEvents.tsx`. Done and ignored events never show.

| Shows | What |
|---|---|
| Always, on top | The main story, even past a hard limit |
| Any time while running | Limited events, challenge modes, end game, weekly and seasonal content. Double drops and stamina bonuses too: they're easy to miss in game |
| The patch they end in | Long-term bonuses: from that patch's first day (`versions.ts`, or the estimated end). Last 3 days if the patch's end isn't known |
| Last 3 days | Bingo and puzzles, web events, any shop whose event is over or done, and in-game shops that restock |
| Never | Log-in and spending rewards, limited-time shops, returning-player events, anything not started yet |

- Parts with a line between them: main story, limited events and challenge modes, end game, weekly, seasonal, the rest (bonuses, web events), and shops at the bottom. Leftover event shops go there.
- Each part's name (`PART_NAMES`) is in the dashed line above it.
- **Folds:** only when a card has more rows than its size, and before anything goes under "+N more". Then three or more weeklies left, three or more seasonal ones, or four or more end game modes share a row that opens; it shows the time of the first to end. Sections fold one at a time until the rest fits, the one with the most time left first. With fewer left they stay plain rows: a click to see one or two things is a click too many. This is decided when the cards load (or their size is changed) and then stays, so nothing jumps while events are ticked off; a fold can go down to "(1 left)".
- Ending soonest first in each part. **Card size** (button on the page, `eventCardSize`): a target of 12 rows unless changed, a fold counting as one, then "+N more", which opens the whole card until the next visit. Two rows of cards that long fit without scrolling at 2560×1440 and 100% scaling, with the browser's bars and the text on top counted (with six named parts that is about the limit; at 125% it is about 7).
- The target gives way to what matters: anything ending within 7 days in the sections above, stamina bonuses, folds and pinned events always show. "Never go past it" makes it a hard limit that only pinned events, the main story and stamina bonuses break (those are for using every day, not for finishing before they end); "+N more" then says how many of those end within 7 days.
- **"New" tag** (`isNew`, `justReset`): on content that started over in the last 24 hours, if its rounds are longer than a week: end game and seasonal content, monthly resets, and the user's own repeating entries. A blue "41d" draws no attention, but many people want to play these on reset. For that first day it isn't left under "+N more" either; with a hard limit it comes after what ends within 7 days. A fold has the tag while anything in it does. Pointing at the row (or a tap, or keyboard focus) takes the tag off once its tooltip closes, if it was up for 0.3 seconds: passing over it doesn't count. The row itself stays where it is. Saved per game in `eventsSeen`.
- **Long-term bonuses are the first to go** when a card is full: they go under "+N more" before any other event and before anything is folded, whatever ends first. In their last 7 days it's the other way around: they always show, and with a hard limit they get a place before events that end sooner.
- **Pins** (on every event on the tab, `eventPins`): always on the Overview until done, whatever the section and also before it starts. A pin goes by section and series or name, so it holds for later runs too. For the user's own entries it's their "always" setting. Pinned events stay out of folds. Ignoring wins over a pin.
- **Entries that are part of an event** are indented under it (`groupRows`), and the two are shown or left out together. If the event is done it's there in green, or in grey if it isn't on the Overview by itself; neither counts for the card size. Where such an entry stands alone (the text on top, the Spending cards) the event's name follows in brackets.
- Names that say nothing by themselves ("Season commissions") have a `cardName` for the Overview, as the line below the name isn't shown there. The daily job spots such names (`saysNothing` in `src/games/events/names.ts`) and lists new ones in its GitHub issue. `name` itself stays the same: marks and phases are saved under it.
- Long names are cut at the colon, then with "…". The tooltip has the whole name.
- **Tooltip** (`EventTip.tsx`): the whole name, what kind of event it is (its section and tag), the reward if known, and the dates. It shows at once at the cursor and goes along with it (beside the card was tried first: too much eye movement), but not over ✓ and ✕. Keyboard focus shows it too, beside the card. On touch screens the first tap shows it and the second goes to the Events tab. The browser's own tooltip was too slow to be found.
- ✓ marks done, ✕ ignores this one time: the same marks as on the Events tab. With a mouse they appear on pointing anywhere in the row, always at its right edge, covering the time left. On touch screens they're always there, next to the time. Always ignoring is only on the tab for now.
- With nothing left to do, a card shows what's coming up, or else the next patch: from `versions.ts`, or estimated from how long the last few patches ran ("around").
- The text on top: the next three limited events to end in any game, under a fixed title. A title that counted them was removed (2026-12-28): the list already says it. End game, shops and weeklies are only on the cards. A game's events that end within an hour of each other share a line, or one patch end would fill it.
- The Spending view's cards warn about limited events and shops in their last 2 days, orange, then red on the last day.
- **The cards must not move when switching views.** All views' top texts share one grid cell (`.view-tops`), so it's always as tall as the tallest. A new view's text goes in there too.

## Adding another game

The plan is the same for every game: same tab, same section order, same daily job, with small tweaks
per game. Written 2026-12-25 from building Genshin's and ZZZ's; what's marked "not checked" is a guess.
ZZZ's and HSR's setups are the ones to start from, not Genshin's.

**What carries over (decided with the user)**
- Section order is order of importance: limited events, end game resets, weekly content, seasonal content, bonus rewards for stamina, log-in rewards, spending rewards, web events. That's ZZZ's full set; Genshin has long-term rewards instead of seasonal, a weekly section with the weekly bosses and the Secret Tsarist Assignment (Monday 04:00 server time), and no log-in or spending sections so far. The stamina one is called "resin" only in Genshin.
- Weekly: small chores that start over each week, ordered by importance. Leave out what fills up by itself while playing.
- Seasonal: modes that run a patch or longer and get updated now and then. A mode with both weekly and season missions gets a row in each section, sharing a `series` so Always ignore covers both.
- Spending rewards: top-up and pull-count events. Log-in rewards: check-ins and free characters.
- Hidden everywhere: banners and character trials, battle pass, permanent features, community and social media events, check-ins outside the game (HoYoLAB, Discord), outfit sales, mail gifts, and side modes (Genshin: the card game and Miliastra; **ask which ones for each game**).
- Long-term (Genshin): runs longer than a patch, mostly exploration, and free top-rarity character picks. In games with the newer sections, those go under seasonal and log-in rewards.
- Web events: real ones first; ones about inviting returning players last, dimmed.
- An unknown kind is shown and reported, never silently dropped. In-game events with no tag at all show under limited without a report.
- Daily, few requests (batch the pages), save only real changes, America server times, credit the source.

**What building ZZZ taught**
- **Look for the text of the patch notes first** (`getAnnContent` on the notice board). It names the season, its side mode and moved resets, so nothing needs typing in each patch. Try the wording on about five past patches (their notes are HoYoLAB posts): one real sentence was missed because of the dot in "Version 3.0".
- **Check that the wiki's event list is complete**: ZZZ's left out whole kinds. Compare it with the notice board and the game.
- **Work out regular resets by date instead of fetching them.** Wiki pages for them come late. Then look only for exceptions (`moved`), from several sources, best first; a moved reset didn't shift the later ones.
- **Extras must be optional**: when a side source is down, keep what was saved and carry on (`optional()` in `update.ts`).
- **Reward amounts from page text are often wrong** (one tier, or the inviter's share). Use reward boxes or HoYoLAB's calendar, else show nothing.
- **Defunct modes can look active**, with no end or a placeholder one. Ask, and hide that version only.
- **Phases that aren't time gated** are for the user to mark (`phases` on an event).

**Steps**
1. Check the source from GitHub's servers with a throwaway branch and workflow, unless the table below says it works.
2. List about a year of the game's events with their tags, and count what each rule would catch. This is how Genshin's rules were found, and it showed which kinds needed a decision.
3. Show the user the kinds that match nothing or could go either way, and ask what to hide. Then write the rules here.
4. Run the updater several times in a row: the list must not change between runs. That caught the notice board's switching time zones.
5. Compare the result with the official event calendar picture by eye, once.

**Code to add**
- `scripts/events/update.ts`: an entry in `GAMES` (wiki and notice addresses, how to list the events, which sorting rules).
- `scripts/events/<game>.ts`: sorting rules, like `zzz.ts`. Tests next to it.
- `src/games/events/<game>.ts` + `.json` (start it as `[]`): sections, resets (monthly, or every so many days), and `events:` in the game's settings (the tab then appears by itself).
- Already generic: the tab, statuses, countdowns, sorting within sections, marks and Always ignore, phases, resets every so many days (`within` a season, `moved`), `nextList`, the issue reporting.
- Shared by HoYo games: `notes.ts`. Still in `zzz.ts` or `hsr.ts` but reusable: `movedResets`, `addRewards`, `notesEvents`, `noteLines`.

**Per game** (addresses in [REFERENCES.md](REFERENCES.md))

| Game | Event list | From GitHub | Known so far |
| --- | --- | --- | --- |
| HSR | Patch notes on the notice board, plus the fandom page `Events` | wiki and notices work | **Built**: see "HSR" below |
| ZZZ | fandom categories `Ongoing Events` + `Upcoming Events`, **not** the `Event` page | wiki and notices work | **Built**: see "ZZZ" below |
| Endfield | Patch notes from the official news feed, plus endfield.wiki.gg's `Events` table | both work | **Built**: see "Endfield" below |
| Arknights | The game's data files on GitHub, plus arknights.wiki.gg's `Event` page | works | **Built**: see "Arknights" below |
| HI3 | The fandom wiki's newest event pages, plus the official patch notes | works | **Built**: see "HI3" below |

**HSR (built 2026-12-25)**

*Sources*
- **The patch notes are the main list** (`getAnnContent` on the notice board; without them the last list stays and the job fails). "New Events" has each event as "■ name" with an "Event Period:" line. On the board only a hidden tag says which clock a time is on: `t_lc` is the server's, `t_gl` is UTC+8. The HoYoLAB copy of the notes writes it out.
- **Wiki, for what the notes leave out**: stamina bonuses, spending and web events. The rendered `Event` page has the list (it redirects to `Events`). It misses events: on 2026-12-25 three of 4.8's had no page. The categories `Ongoing Events` and `Upcoming Events` are empty.
- **HoYoLAB's calendar** (`api.ennead.cc`, `starrail`): reward amounts and running end game rounds. Its server times are Europe's clock. It can call an event by its story's name ("Planarcadia Reverie" is "En-nah" Arcadia Symphony!).
- Tried on the notes of 4.0 to 4.7 with those patches' wiki pages: every event landed where it was decided, with no unknown kinds, and all end game rounds were read.

*End game*
- Apocalyptic Shadow, Pure Fiction and Memory of Chaos run 42 days, a new one every 14 days, Monday 04:00 server time. **A short patch shifts all later rounds**, unlike in ZZZ: around 4.5 each mode had one of 35 days. So the job saves the announced rounds (`hsr-rounds.json`) and the app counts on from the last one (`rounds.ts`).
- **5.0 replaces Pure Fiction with Isee's Odyssey**, in the same place in the rotation, six weeks a round. Source: HoYoverse's Developer Radio, 2026-12-14 (HoYoLAB post 47788144, a picture). Its week 1 is Apocalyptic Shadow's round of 2027-02-08, so Pure Fiction's last round ends 2027-02-22. Already in the app; if the notes give other dates, those win. The post says it may still change: check with 5.0's notes.
- Anomaly Arbitration is like Genshin's Stygian Onslaught, and harder than the rotating modes: one per patch, first day to last. Its theme is in the notes.
- A mode in the notes that isn't known is reported.

*Weekly and seasonal*
- Weekly roguelike points (the game only says "points"; both modes are thought of as roguelikes): since 4.2 Currency Wars and Simulated / Divergent Universe share one track, so either does. Then Echo of War, 3 runs.
- Currency Wars: one row per patch, as it gets something new every patch (its in-game countdown is the patch's end too). The season's name is from the wiki.
- Divergent Universe: a season runs about a year and ends with the x.0 patch (wiki: The Human Comedy until 3.0, Protean Hero until 4.0). No source gives the current one's end; the in-game countdown matches the end of 5.0, 2027-03-17. **Typed in by hand** (`SEASONS` in `src/games/events/hsr.ts`); a new season shows without an end until one is added.

*Rules (`scripts/events/hsr.ts`), decided 2026-12-25*
- Hidden: battle pass, character trials (Aptitude Showcase, Novaflare), outfit sales (Fashion Guide of the Cosmos), outfit draws (Cosmic Aesthetics; see TODO.md), collaboration overview pages, streams, permanent events.
- Stamina: Planar Fissure, Garden of Plenty, Realm of the Strange, Treasure Hunt, and Ready to Move Out (next version's relics early, plus daily Trailblaze Power).
- Log-in: check-ins and free characters. Spending: top-ups, pull counts, and gifts for pulling a certain character.
- Limited: everything else, Relic Recon included.
- Parts of one event ("X: Y" after "X", or listed as `"Y":` in its text) are one row, like 4.7's "Grab Your Opening Gifts". An expandable row, done when all its parts are, is for the next time one comes around (anniversaries and the like).

**ZZZ (built 2026-12-25)**

*Source*
- The `Event` page's list leaves out every recurring kind (logins, double drops, end game) and lagged behind even for normal ones. `action=query&generator=categorymembers&gcmtitle=Category:Ongoing Events` (and `Upcoming Events`) with `prop=revisions` gives the names and the pages in one request each. It had all 12 events on the notice board, plus 3 upcoming ones. Finished events can linger in it, so go by the end date.
- The box is `{{Event Infobox}}`, not `{{Event}}`. Same fields, but up to three types (`type`, `type2`, `type3`), and times may lack seconds or the hour. Offsets are written `GMT+8` or `UTC+8`. The end can be `none` (permanent) or `unknown`.
- An end of 05:59:59 with no offset is the patch's end in UTC+8 (16:59 the day before in America); the wiki forgets the offset sometimes. The notices' text says which.
- Pages appear 1 to 5 weeks ahead for mid-patch events, but only a day ahead for those starting with the patch. Some special modes came up to 25 days late.
- Shiyu Defense's and Deadly Assault's pages are made on the day or up to 8 days late, so the app works those out: every 14 days at 04:00 server time, counted from 2026-12-25 and 2026-12-18. A patch can bring one forward (Deadly Assault on 2026-12-02 instead of 12-04; the one after was on schedule again). The job looks for that, see below.
- Notice board: `getAnnList`, both `list` and `pic_list`. Names are inside quotes: `"X" Event Details`. Three requests in a row gave the same times.

*Rules (`scripts/events/zzz.ts`), tried on the 265 event pages from September 2025 on*

| Kind | How to tell | Pages |
| --- | --- | --- |
| In-game limited | any other tag, or none | about 60 |
| End game | `group` Outpost Battlefront: Shiyu Defense, Deadly Assault. The same group's Threshold Simulation and Annihilation Simulacrum are seasonal | 73 |
| Stamina (Battery Charge) | `group` Double Drops, Triple Drops | 23 |
| Seasonal | `group` Region Exploration | 2 |
| Web | first type Web, or `group` Assembly Commission / Pre-Registration & Returning; the "Return to Ridu" ones are about inviting | 8 |
| Hidden | City Fund (battle pass, by name), The Final Callback and Potential Hypothesis (trials, 40 Polychromes each), Collaboration (an umbrella page), Permanent or no end, Sub, Web + Social Media | 50 |
| Log-in rewards | `group` Check-In, Special Visitor; Marcel Anniversary Gifts | 34 |
| Spending rewards | untagged, so by name: Filmgoer Thank-You Gift (top-up), Signal Search Thank-You Gift (pulls) | 4 |
| Weekly content | `group` starts with Enigma: only a hint that a season started, the rows come from the patch notes | 4 |
| One-offs, by name | Battle Trial: Tidal Wave (tower, no known end), Angels Support Operation (outfit for finishing other events), Inter-Knot Membership Surprise Supply and Gilded Surprise (daily missions), Silver Blade Unleashed (an agent upgrade, not an event) | 5 |

Untagged spending events should be caught by text too ("purchasing Monochromes", "spend a specified number of Encrypted Master Tapes"), as new ones may have new names.

*Sections, in order (decided 2026-12-25)*

1. **In-game limited**, including the one-offs Angels Support Operation, Surprise Supply and Gilded Surprise.
2. **End game**: Shiyu Defense, Deadly Assault.
3. **Weekly content**, by importance instead of date: weekly bounty, Notorious Hunt (3 free runs), the side mode's weekly missions. Ridu Weekly is left out: it fills up by itself while playing.
4. **Seasonal content**: anything that runs a patch or longer and gets updated now and then. Season commissions, the side mode's season missions, then Annihilation Simulacrum and exploration guides by date. Left out as defunct: Battle Trial: Tidal Wave and Threshold Simulation's Myriad Endgame (HoYoLAB's calendar has no end for it either; the wiki's 2027-01-31 is likely a placeholder). Only those versions are hidden, so a new one shows up.
5. **Bonus drops for Battery Charge**
6. **Log-in rewards**
7. **Spending rewards**
8. **Web events**

*Weekly content: Enigma of the Labyrinth ("Operation Bagel")*
- The kind of mode most of these games have: casual, repeatable, with a small weekly chore. It replaced Hollow Zero in that role; a Hollow Zero run can still fill the weekly bounty.
- Weekly reset: Monday 04:00 server time. The weekly bounty goes on across patches.
- A season is one patch, launch to maintenance. The daily job takes its dates from the notice board.
- Season commissions come in phases, not time gated: finish one to open the next. The user marks which one they're on (`eventPhases` setting); a new season starts at I.
- Each season adds a side mode with weekly and season missions and a shop: Spooky Trial in 3.3, Auction Tycoon in 3.4. Its last week ends with the season, not on Monday.

*What the job works out by itself (each with a fallback, so nothing has to be done per patch unless it's wrong)*
- **Season and side mode**: from the "Version X Update Details" notice's text (`getAnnContent`). A side mode is "Enigma of the Labyrinth: X, Event Duration: ..." under New Gameplay (3.4) or 'Adds the new "X" themed event' in the Enigma part (3.3). Tried on the notes of 3.0 to 3.4: found both side modes, and none in 3.1 and 3.2, which had none. Wording can change; the job's log then says "No side mode found". It's assumed to have weekly and season missions.
- **Phase count**: the wiki's `Enigma of the Labyrinth/Seasons` page, else the last known.
- **Moved resets** (Shiyu Defense, Deadly Assault), saved in `zzz-resets.json`. Best source first: the patch notes ("The end time for Deadly Assault ... has been adjusted from ... to ...", 3.0, six weeks ahead; "Phase I ... will be updated on ...", 3.4, on the day), the round's wiki page (had 3.4's early end 3 days before), HoYoLAB's calendar. The resets after a moved one stay on schedule: true both times.
- **Polychrome amounts**: HoYoLAB's event calendar, which has the same numbers as the in-game Polychrome Guide but only for the main events. HoYoLAB wants a login for it, so it's read through `api.ennead.cc`. The guide itself isn't published anywhere (looked 2026-12-25). Amounts only seen in game can go in `REWARDS` in `src/games/events/zzz.ts`; they show when the job finds none.

**Endfield (built 2026-12-25)**

*Sources*
- **The patch notes are the main list**, from the official news feed (JSON, address in [REFERENCES.md](REFERENCES.md)). "New Events" has each event as "1. [Name] Kind Event" with "Event Time:"; "Event & Gameplay Updates" has Echoes of War's seasons and Umbral Monument's event. Same layout in all seven patches from 1.1 to 1.7: every event was read, with none unknown. They come out on patch day.
- **Wiki, for what the notes leave out**: the Cargo table `Events` (name, kind, start and end per server group, in UTC) gives every event since launch in one request, 120 on 2026-12-25. Only the wiki has the 3-day sign-ins in a patch's last week. It gets a new patch's events 4 to 9 days early.
- **Official per-event notices** (same feed) for one-offs missing from the notes: Party Together, Journey of the Long-Ear, Protocol Invitation.
- GitHub's servers can read all of it (tested 2026-12-25, 3 rounds). If the wiki can't be read, what it gave before stays.
- When they disagree, the notes win. The wiki had the wrong end for Roaming Wilderpaw (Jan 6; officially Dec 23), Corrupting Surge (Jun 4; officially May 22) and Northward to Peril (before its start). Its kinds are also spelled unevenly (`mail`, `camera` / `Camera`).
- The wiki lacks future runs of Sanity Supply (the notes have them), as its page shows one run at a time.

*Reading the notes*
- Times are server time, America UTC-5. "Before version update and maintenance" and "Throughout the ... version" mean the patch's end, 17:00 the day before in America. The date is in the wiki's `Versions` table, an estimate until announced.
- The date style changed from "2026/03/29 11:59" (1.1) to "Dec. 23, 2026 at 11:59". Months can be "June", "July" or "Sept.".
- Traps: the kind can come before the name ("Typhoeus Narrative Event [..]"); "Limited-Time Sign-In" lacks the word "Event"; Sanity Supply lists several runs, and separate lines per server when a run meets the patch's end; 1.5 has "■ Event Time:" instead of "·".
- Some events have a shop open longer than the event: Contingency Contract's Secret Sanctuary (up to 5 weeks after its start), AIC Support's Goods Exchange (about 6 days more).

*Sections (`scripts/events/endfield.ts`), decided 2026-12-25*

| Section | What goes in |
| --- | --- |
| In-game limited | Fun & Games, Challenge (all but the end game ones), Guide, Camera, Building, AIC Production, Supply, Space Exploration, Fest, puzzle sets (Delver of the Cryptic), and unknown kinds, which are also reported |
| End game | Echoes of War (its cycles, about a week each: see below), Umbral Monument's reward event ("Monumental ...", 2 to 4 weeks, one per patch), Contingency Contract (June and November so far) |
| Weekly | Weekly Routine (Monday 04:00, 500 Oroberyl) |
| Sanity | Sanity Supply (about every 3 weeks, 7 days), Contingency Readiness |
| Log-in rewards | Sign-In, Giveaway (a free 5★ operator), Celebration events that are check-ins; other Celebration ones are limited events |
| Spending rewards | Tribute (monthly pass); one so far |
| Web events | Events played on a web page. The notes call them Fun & Games; only the details say "web event" (OrbiPom, Prezzies). Inviting returning players: dimmed |

- **Echoes of War shows the cycle, not the season** (asked for by the user). A season (3 to 4 weeks, two per patch, back to back) has three cycles, each with three stages of its own, and stars start over with each. The last one ends with the season, so the season itself isn't listed.
  - Dates are worked out (`splitSeasons`): the second and third cycle start 7 and 14 days after the season, at 04:00; the third lasts until the season ends. The season's dates come from the notes, which don't give the cycles' own. The job reports it when they stop saying "3 cycles".
  - **Don't use the wiki's dates for the cycles**: checked for all eight seasons on 2026-12-29, both of 1.7's were a day early. The dates in its list of stages are better, but only cover stages that are new.
  - **The 7 days are an assumption** (accepted by the user 2026-12-29): no official source has the cycles' dates. New stages opened on the expected day in the second cycle of seven of the eight seasons (the other had none there), but in the third only in the first season. Wrong in game? Correct `splitSeasons`.
  - The stages, under the name, are from the wiki's `Echoes of War` page (`{{EoW season}}`). Without it a cycle is listed without them. The season's 300 Oroberyl isn't shown: it's only for new stages, spread over the cycles.
  - The next cycle is hidden until 2 days before it starts (`hiddenEarly`; asked for by the user), to keep the list short.
- Hidden: banners and Combat Drills, Protocol Pass, permanent and beginner activities, Return, giveaways by mail, Discord and other community events.
- Weekly chores left out as minor, mostly done along with the dailies: Stock Bill shops. Etchspace Salvage is a defunct legacy mode.
- **Delver of the Cryptic**: the stages are permanent, but a limited event comes with each new set. The notes give its start and no end; it's taken to end with the patch (decided 2026-12-25). Esoteric Mycology (1.7) is the last set; a new version is promised for 2.X, and the same rule should apply.
- **Shattered Protocol** (coming in 2.X, permanent): tentatively a new seasonal section, like HoYo's modes of that kind. The job reports it when the patch notes first name it; see [TODO.md](../TODO.md).

**Arknights (built 2026-12-26)**

No patches: events follow each other, so nothing "ends with the patch". Addresses in [REFERENCES.md](REFERENCES.md).

*Sources*
- **The game's data files are the main list**: kind, times and shop end of every event. Without them the last list stays and the job fails. New events mostly appear there on launch day.
- **Wiki, for the rest**: upcoming events (about 6 weeks ahead), birthday and web events. An event in both is matched by days and a word in common, as names differ ("Friendship and Magic" is "Friendship Sign-In Event" in the game). If the wiki can't be read, what it gave before stays.
- **Official notices**: correct the dates of events only the wiki has. Optional.
- Compared for July 2025 to December 2026, 57 wiki events against 110 rows from the game: only the five the game lacked were left over (two upcoming, two birthdays, one web event), and every kind was known.
- The game's start can be some hours before the official one (05:00 instead of 08:00 on 2026-12-17). Left as is: the ends match.

*Sections (`scripts/events/arknights.ts`), decided 2026-12-26*

| Section | What goes in |
| --- | --- |
| Main story | Main story chapters |
| Story events | Side stories, reruns and mini stories, with a label. Shops stay open 3 to 7 days longer |
| Challenge and special modes | Contingency Contract (in a file of its own), Trials for Navigator, Vector Breakthrough, Stronghold Protocol, Duel Channel, Icebreaker Games, one-offs, limited mission sets, and unknown kinds, which are also reported |
| Weekly | Annihilation: Monday 04:00, UTC-7 |
| Monthly and seasonal | Integrated Strategies' monthly squad and contracts (newest theme, while it gets updates), Stationary Security Service (16th), the rotating Annihilation map |
| Shops | Certificate shop (1st). On the Overview it's with the shops, for its last 3 days |
| Sanity | All supply stages open; the last five came with Contingency Contract or Vector Breakthrough |
| Log-in rewards | Sign-ins, lucky draws, birthdays, collabs without stages, free daily pulls on limited banners |
| Web events | From the wiki only |

- Hidden: banners, outfits and packs, the monthly card promotion, beginner and returning player events (they're not in the files used), permanent modes without a deadline (Reclamation Algorithm), weekly missions (they fill up with the dailies).
- Stationary Security Service resets monthly since July 2023, more often before that, so old videos disagree. The 16th comes from its seasons (four months, from the 16th); neither it nor the certificate shop's 1st was checked in game.

**HI3 (built 2026-12-26)**

*Sources* (more in [REFERENCES.md](REFERENCES.md))
- **The wiki's page per event is the main list**: the 100 newest pages of `Category:Events`, in two requests. Its lists of ongoing events are out of date. Mid-patch events get a page 10 to 20 hours before they start. Without the wiki the last list stays and the job fails.
- **One person makes all those pages.** If there's none for a patch after 3 days, the job reports it, and the main events from the patch notes are what's left.
- **Official patch notes** (news feed), for what has no page yet. Headings give the kind and name. An event that's only "coming soon" has `startUnknown`: shown as "Date not announced", below the dated ones, until its page appears. Tried on the notes of 8.4 to 9.2: every patch's dates and events were read.
- **HoYoLAB's "Update Content Preview" post**, when a patch has one: start dates for those events. Optional.

*Sections (`scripts/events/hi3.ts`), decided 2026-12-26; tried on the 103 pages of 8.5 to 9.2, with no unknown kinds*

| Section | What goes in |
| --- | --- |
| Main story | Story chapters' limited missions |
| In-game limited | Featured events, reruns, and anything without a rule |
| End game | Superstring Dimension, Memorial Arena |
| Weekly | Elysian Realm, Universal Mirage |
| Score challenges | Hot on the Trail, Powered Duo, Star-Tempering Clash (by name) |
| Bingo and puzzle | By tag, and Interstellar Cabbage Patch by name. Apart from the limited events because they matter less |
| Log-in and free rewards | Log-in events, and untagged ones that only ask for missions elsewhere (by their introduction) |
| Limited-time shops | Time Capsule, outfit shops, and outfits sold at a fixed price (pages with a "Price" part) |
| Spending rewards | Top-up and spend bonuses |
| Web events | By tag |

- Hidden: battle pass, and outfits won by drawing ("Outfit Supply"), which belong with the banners (see [TODO.md](../TODO.md)). Left out of the weekly section: Armada and Sim Battle, as outdated.
- An event's shop is a part of its page with a time of its own that ends later, usually by a week.

*End game times* (server time)
- These modes close between rounds, so they're `rounds` in the settings instead of resets: "Ends in" while open, "Opens in" while closed. A mark counts for one round only.
- Superstring Dimension: Monday 15:00 to Wednesday 22:00, and Friday 15:00 to Sunday 22:00 (wiki, `Q-Manifold`).
- Memorial Arena: Tuesday 04:00 to Monday 04:00.
- Their colors change later than the usual 3 days and 1 day (`warn`), or they'd nearly always be orange: Superstring Dimension at 36 and 12 hours, Memorial Arena at 48 and 18.
- Elysian Realm opens some hours after Monday's reset; the hour isn't known, so the app doesn't mention it.

**Traps found with Genshin**
- Wiki dates can be wrong, and its info box can disagree with its own text. Trust the notices for ends.
- A notice's `start_time` is when it was posted, not when the event starts.
- News sites had several wrong dates. The official calendar is right but a picture.
- Wiki tags change or come late: a thin new page can land in the wrong section for a day or two.
- Anyone can edit the wiki, so only links to official sites are kept.
