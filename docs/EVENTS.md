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

## Later

- Other games: the HSR and ZZZ wikis have similar event lists, but many events there are only tagged "In-Game", so they need rules of their own.
