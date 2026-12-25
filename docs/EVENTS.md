# Events tab: design

Status: built for Genshin and ZZZ 2026-12-25. A daily GitHub job (`.github/workflows/events.yml`) fetches the
events, sorts them by fixed rules and saves a list the app shows. Nothing in it needs a person or an AI.

- `scripts/events/`: `update.ts` fetches (three to six requests a day per game), `parse.ts` has the shared parts and Genshin's rules, `zzz.ts` ZZZ's. By hand: `node scripts/events/update.ts`
- `src/games/events/<game>.json`: the saved list, written by the job; don't edit it. `<game>.ts` next to it: section names and order, resets on a fixed cycle, credits
- `src/calc/events.ts`: upcoming, live, ending soon (last 3 days), order. Worked out from the viewer's clock, so it needs no job
- `src/ui/EventsView.tsx`: the tab

The job only saves and redeploys when something changed; an event merely finishing doesn't count. Daily
because web events can be announced mid-patch and dates get corrected. If a game's wiki can't be read, that game's
last list stays, the others still update, and the job fails.

## Sections, in display order (Genshin; ZZZ's are further down)

1. **In-game limited events**
2. **End game resets**: Stygian Onslaught, Spiral Abyss, Imaginarium Theater
3. **Bonus rewards for resin**: Overflowing Favor and the like
4. **Long-term bonus rewards**: exploration rewards, usually 2+ patches, and pick-a-free-5★ events
5. **Web events**: main ones first, returnee/invite ones after them as low priority

Not shown: wish banners and their test runs, battle pass, To Temper Thyself and Journey Far, Genius
Invokation, community/HoYoLAB/social media events, Archon Quest rewards, Miliastra Wonderland, outfit sales, mail gifts.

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

1. Hidden: `group` is Battle Pass, Miliastra Pass, Miliastra Wonderland, Test Run, The Forge Realm's Temper, Heated Battle Mode, Archon Quest, To Temper Thyself and Journey Far, Submission, Repertoire of Myriad Melodies Update, Sub (part of another event), Indefinite, Discount (outfit sales) or Mail; or "Miliastra" in the name or `group2`; or the end is "none" (permanent). An end that is just missing shows as not known.
2. `type` Web: hidden if `group` is Login (HoYoLAB check-in) or the page is about social media posts (or links to `belugacpn.jp`); returnee if it mentions returning Travelers, inviting and a prize draw; otherwise a main web event.
3. `group` Stygian Onslaught: end game.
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
- For others, the notice board's end beats the wiki's when they differ, and the job's log says so.
- In-game times are server time: America. Web events give their own zone, usually UTC+8, and are converted.

## Done and ignored

Marks are kept per game in the `eventMarks` setting (so they're in backups). Done events turn green,
ignored ones are dimmed. Neither moves: the list stays chronological. Both can be undone. Upcoming events can only be ignored.

- A mark belongs to one run of an event: same name, start within a week, so a corrected date keeps it and a returning event starts fresh.
- What resets: done and ignored both last until the reset.
- An ignored event offers **Always**: from then on every later run or reset starts ignored, until undone. It goes by the event's name, or its `series` where names change or several rows belong together (Stygian Onslaught, Return to Ridu, a side mode's two rows).
- For the planned Overview summary of all games' events: leave out ignored ones (`mark` on what `eventSections` returns).

## Adding another game

The plan is the same for every game: same tab, same section order, same daily job, with small tweaks
per game. Written 2026-12-25 from building Genshin's and ZZZ's; what's marked "not checked" is a guess.
For HSR, start from ZZZ's setup, not Genshin's: the games have the same kinds of content.

**What carries over (decided with the user)**
- Section order is order of importance: limited events, end game resets, weekly content, seasonal content, bonus rewards for stamina, log-in rewards, spending rewards, web events. That's ZZZ's full set; Genshin has long-term rewards instead of seasonal, and no weekly, log-in or spending sections so far. The stamina one is called "resin" only in Genshin.
- Weekly: small chores that start over each week, ordered by importance. Leave out what fills up by itself while playing.
- Seasonal: modes that run a patch or longer and get updated now and then. A mode with both weekly and season missions gets a row in each section, sharing a `series` so Always ignore covers both.
- Spending rewards: top-up and pull-count events. Log-in rewards: check-ins and free characters.
- Hidden everywhere: banners and character trials, battle pass, permanent features, story completion rewards, community and social media events, check-ins outside the game (HoYoLAB, Discord), outfit sales, mail gifts, and side modes (Genshin: the card game and Miliastra; **ask which ones for each game**).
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
- In `scripts/events/zzz.ts` but reusable for HoYo games: `noticeText`, `patchNotes`, `movedResets`, `addRewards`. Move them to a shared file when a second game needs them.

**Per game** (addresses in [REFERENCES.md](REFERENCES.md))

| Game | Event list | From GitHub | Known so far |
| --- | --- | --- | --- |
| HSR | Patch notes on the notice board, plus the fandom page `Events` | wiki and notices work | See "HSR" below |
| ZZZ | fandom categories `Ongoing Events` + `Upcoming Events`, **not** the `Event` page | wiki and notices work | **Built**: see "ZZZ" below |
| Endfield | endfield.wiki.gg or the official news site; events not looked at | not tested | The wiki sometimes refuses requests. Ends can be words ("before the version update") |
| Arknights | `activity_table.json` in the game data on GitHub | not tested, likely fine | Real start and end times, about two weeks ahead. No version numbers |
| HI3 | Marisa's calendar covers the whole patch; events not looked at | **refused (403)** | Needs another way: a PC, or HoYoLAB posts |

**HSR: sources and kinds (checked 2026-12-25, nothing built)**

*Sources*
- **Patch notes are the main list** (`getAnnContent` on the notice board; older ones as HoYoLAB posts). Read for 4.0 to 4.8: every one has "New Events", each event as "■ name" with an "Event Period:" line (sometimes "Availability:" or "Claim Period:"). Ends are a time, "end of Version X", "Before the end of Version X" or "During Version X". The HoYoLAB copy names the zones, the notice board's text drops them: 03:59 on the patch's last day is UTC+8, other 04:00 / 03:59 / 12:00 times are server time.
- **Wiki, for what the notes leave out**: stamina bonuses, spending and web events, outfit sales. The `Events` page builds its list from a template, so read the rendered page (`action=parse`). It misses events: on 2026-12-25 "En-nah" Arcadia Symphony!, Containment Starts With a Roll and Ready to Move Out had no page. The categories `Ongoing Events` and `Upcoming Events` are empty. Times in the box can be mistyped ("3:59:").
- **HoYoLAB's calendar** (`api.ennead.cc`, `starrail`): Stellar Jade amounts, stamina bonuses, end game rounds. Its server times are Europe's clock. It can call an event by its story's name ("Planarcadia Reverie" is "En-nah" Arcadia Symphony!).

*End game*
- Apocalyptic Shadow, Pure Fiction and Memory of Chaos normally run 42 days, a new one every 14 days, at 04:00 server time. The patch notes list the rounds with start and end, under Gameplay.
- **A short patch shifts all later rounds**, unlike in ZZZ: around 4.5 each mode had one round of 35 days, and the rounds after it stayed a week earlier. So count from the latest round in the patch notes, not from a fixed date. One round (Memory of Chaos, 2026-09-28) started with the patch instead of at 04:00.
- Anomaly Arbitration changes with every patch; its theme is in the notes ("This Period's Theme").

*Weekly and seasonal*
- Since 4.2, Currency Wars and Simulated / Divergent Universe **share one weekly points track** (Monday 04:00 server time).
- Currency Wars seasons are long: Zero-Sum Game ran from 3.7 to the end of 4.6, Voyage Into the Canvas started with 4.7 and has no known end.

*Kinds on the 173 wiki pages from December 2025 on*
- Clear by tag: Cyclical Extrapolation (Divergent Universe's weekly page), Nameless Honor (battle pass), Aptitude Showcase (trials, tagged after all), Login, Store (spending), Web, Collaboration alone (umbrella pages), no end (permanent).
- Clear only by name, tagged just "In-Game": Planar Fissure, Garden of Plenty, Realm of the Strange (stamina bonuses, sometimes "300%"), Fashion Guide of the Cosmos (outfit sales), Come With Me, Take the Journey (web, returnees).
- Free characters are not tagged Login: Commencement Reception, Fate Contract: Renewal, Intersecting Melodies. Their text says "log in to the game to claim".
- 4.7's "Grab Your Opening Gifts" is one event in the notes but six login pages on the wiki.
- To decide with the user: Ready to Move Out, Treasure Hunt, Relic Recon, Novaflare trials, Phantasia Showstage, Gift of Tempered Blade, and the weekly and seasonal rows.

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

**Traps found with Genshin**
- Wiki dates can be wrong, and its info box can disagree with its own text. Trust the notices for ends.
- A notice's `start_time` is when it was posted, not when the event starts.
- News sites had several wrong dates. The official calendar is right but a picture.
- Wiki tags change or come late: a thin new page can land in the wrong section for a day or two.
- Anyone can edit the wiki, so only links to official sites are kept.
