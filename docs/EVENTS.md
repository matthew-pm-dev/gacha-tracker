# Events tab: design

Status: built for Genshin 2026-12-25. A daily GitHub job (`.github/workflows/events.yml`) fetches the
events, sorts them by fixed rules and saves a list the app shows. Nothing in it needs a person or an AI.

- `scripts/events/`: `update.ts` fetches (three requests a day), `parse.ts` has the rules. By hand: `node scripts/events/update.ts`
- `src/games/events/genshin.json`: the saved list, written by the job; don't edit it. `genshin.ts` next to it: monthly resets, credits
- `src/calc/events.ts`: upcoming, live, ending soon (last 3 days), order. Worked out from the viewer's clock, so it needs no job
- `src/ui/EventsView.tsx`: the tab

The job only saves and redeploys when something changed; an event merely finishing doesn't count. Daily
because web events can be announced mid-patch and dates get corrected. If the wiki can't be read the
job fails and the last list stays.

## Sections, in display order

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
- End game modes: done lasts until the reset, ignored stays until undone.
- For the planned Overview summary of all games' events: leave out ignored ones (`mark` on what `eventSections` returns).

## Adding another game

The plan is the same for every game: same tab, same section order, same daily job, with small tweaks
per game. Written 2026-12-25 from building Genshin's; what's marked "not checked" is a guess.

**What carries over (decided with the user)**
- Section order is order of importance: limited events, end game resets, bonus rewards for stamina, long-term rewards, web events. The third is called "resin" only in Genshin.
- Hidden everywhere: banners and character trials, battle pass, permanent features, story completion rewards, community/social media/check-in events, outfit sales, mail gifts, and side modes (Genshin: the card game and Miliastra; **ask which ones for each game**).
- Long-term: runs longer than a patch, mostly exploration. Free top-rarity character picks go here too.
- Web events: real ones first; ones about inviting returning players last, dimmed.
- An unknown kind is shown and reported, never silently dropped. In-game events with no tag at all show under limited without a report.
- Daily, few requests (batch the pages), save only real changes, America server times, credit the source.

**Steps**
1. Check the source from GitHub's servers with a throwaway branch and workflow, unless the table below says it works.
2. List about a year of the game's events with their tags, and count what each rule would catch. This is how Genshin's rules were found, and it showed which kinds needed a decision.
3. Show the user the kinds that match nothing or could go either way, and ask what to hide. Then write the rules here.
4. Run the updater several times in a row: the list must not change between runs. That caught the notice board's switching time zones.
5. Compare the result with the official event calendar picture by eye, once.

**Code: what is Genshin's only and must become per game**
- `scripts/events/update.ts`: wiki and notice addresses, event list page name, output file.
- `scripts/events/parse.ts`: the hidden/limited/resin lists, "Primogem", "Traveler", the Stygian Onslaught rule, the server offset, the allowed link sites, and `{{Event}}` field names (not checked for other wikis).
- `src/calc/events.ts`: the section name "Bonus rewards for resin". Its resets are monthly only (`MonthlyReset`); a mode on another cycle needs either a new kind of reset or its dates from the wiki.
- `src/games/events/<game>.ts` + `.json`, `events:` in the game's settings (the tab then appears by itself), and the new JSON in `events.yml`'s `git add`.
- Already generic: the tab, statuses, countdowns, sorting within sections, `nextList`, the issue reporting.

**Per game** (addresses in [REFERENCES.md](REFERENCES.md))

| Game | Event list | From GitHub | Known so far |
| --- | --- | --- | --- |
| HSR | fandom page `Events` (`Event` is only a stub) | wiki and notices work | Same table layout. Tags seen: Login, Nameless Honor (battle pass), Cyclical Extrapolation, Simulated Universe, Collaboration; many only "In-Game". Planar Fissure looks like the stamina bonus. "Aptitude Showcase" is character trials, untagged, so hide by name. Notices put several end dates in one: read the text |
| ZZZ | fandom page `Event` (`Events` is only a stub) | wiki and notices work | Same table layout. Tags seen: Threshold Simulation, Annihilation Simulacrum, Audition Stage, Collaboration; many only "In-Game". No upcoming events were listed on 2026-12-25, so check whether it lists them early enough |
| Endfield | endfield.wiki.gg or the official news site; events not looked at | not tested | The wiki sometimes refuses requests. Ends can be words ("before the version update") |
| Arknights | `activity_table.json` in the game data on GitHub | not tested, likely fine | Real start and end times, about two weeks ahead. No version numbers |
| HI3 | Marisa's calendar covers the whole patch; events not looked at | **refused (403)** | Needs another way: a PC, or HoYoLAB posts |

HSR's and ZZZ's end game cycles weren't looked up. HSR and ZZZ are the easiest next: same wiki
software, same kind of notice board, already reachable.

**Traps found with Genshin**
- Wiki dates can be wrong, and its info box can disagree with its own text. Trust the notices for ends.
- A notice's `start_time` is when it was posted, not when the event starts.
- News sites had several wrong dates. The official calendar is right but a picture.
- Wiki tags change or come late: a thin new page can land in the wrong section for a day or two.
- Anyone can edit the wiki, so only links to official sites are kept.
