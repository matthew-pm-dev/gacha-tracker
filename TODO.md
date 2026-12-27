# To-do log

Changes and fixes to make later. The user adds to this whenever they notice something while using the
app, and the list gets worked through in a later work session.

**Adding something:** put a line under "Open" in any wording, even a few words, or tell Claude to add it.

**For agents:**

- When the user mentions something to add, log it here. **Adding an entry is not a request to build it**; build only when they ask.
- Keep what the user asked for intact. Put your own findings and suggestions under a separate "Notes" line, so it stays clear which is which.
- Newest entries go at the bottom of "Open", with the date added.
- When an entry ships, delete it (git keeps the history) and update PLAN.md if it changes something described there.
- Bigger features that need a design discussion go in [PLAN.md](PLAN.md); leave a one-line pointer here if useful.
- This file is public like the rest of the repo: no personal data or spending figures (see "Privacy" in [CLAUDE.md](CLAUDE.md)). Personal notes go in `private/NOTES.md`.

## Open

- **High priority: get the Arknights tracker implemented** *(added 2026-12-24)*.
  - Notes: Arknights has no banner types, pity rules, item list or banner list in the app yet, and its shop is only the Monthly Card. The banner rules are in [docs/GAME-RULES.md](docs/GAME-RULES.md) and sources in [docs/REFERENCES.md](docs/REFERENCES.md). What was asked for on its banners is in the auto-updates entry below. Read [docs/PULL-TRACKER.md](docs/PULL-TRACKER.md) and discuss the design first.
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
- **Automatic banner updates: what's left** *(added 2026-12-24)*. Genshin, HSR, ZZZ, Endfield and HI3 update themselves every day, art included ([docs/BANNERS.md](docs/BANNERS.md)). Left: Arknights.
  - Sources researched 2026-12-24, all six games: see "Keeping versions and banners up to date" in [docs/REFERENCES.md](docs/REFERENCES.md).
  - **Decided (user, 2026-12-24):**
    - Goal: fully automatic, on a GitHub schedule. Another way only where GitHub can't fetch something.
    - America (NA) dates wherever servers differ. Several regions maybe later, if the app goes public.
    - "Until the version update" means the end date is the next patch day.
    - Estimated and unknown dates are shown, marked as such, during development. Later: polish so there are none left.
    - Unofficial sources are fine where they work and are better.
  - **To verify (user):** in game, when Endfield's Rossi rerun weapon banner (Scarlet Claws) ends. First runs last 3 banner cycles; for reruns, the official notice gives one end for the operator and the weapon ("before version update"), and Gilberta's ended together on Dec 16, so the list has Jan 6 for both, marked as an estimate.
    - Arknights: list every banner players can pull on right now. For the ones that are always there and rotate (standard, kernel), fetch the current rate-ups and change them when the game does, both on the banner card and in the recommended picks while logging pulls.
  - Notes, Arknights: the app has no Arknights pull tracking at all yet (no banner types, pity rules or item list), so that comes first. The banner rules are in [docs/GAME-RULES.md](docs/GAME-RULES.md), sources in REFERENCES. Each two-week rotation can be its own dated banner in the list, like the other games' reruns, so old pulls keep the rate-ups they were made under.
  - Notes: GitHub's servers can read Arknights' sources (tested 2026-12-26).
  - Notes, known loose ends: Endfield's Moongleam and Casual Roamer have no end date until their third Chartered banner is known; the updater fills it in. Casual Roamer starts Nov 25 in the list but Nov 24 in America; a saved run is matched by its start date, so changing it needs care. HI3's dates that come only from a fan site are estimates too, but aren't marked. HI3's Senadina rerun in 9.1 starts Nov 20 in the list but Nov 19 per HoYo; same care with changing it. Fest of Brilliance (May, a pick-your-operator banner) isn't listed.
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
