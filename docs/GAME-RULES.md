# Game rules behind the app

How each game's shop and currencies work, where it isn't obvious from `src/games/<game>.ts`. Public game facts only. Gacha rates and sources are in [REFERENCES.md](REFERENCES.md); pull rules in [PULL-TRACKER.md](PULL-TRACKER.md).

## HoYo games

- Weekly reset is Monday.
- First-time doubles reset occasionally, usually around an anniversary.

## Honkai Impact 3rd

- Real money buys only Crystal packs (first-time double), B-Chip packs (same price tiers, no double) and the Monthly Card. Battle passes and bundles are bought in game with B-Chips, which is where most Crystals come from. So both steps are recorded: the "Spend B-Chips" form stores purchases with `paidWith`, which cost no money of their own; the Summary prices them at the average paid per B-Chip and moves B-Chips spent on Crystals into cost per pull.
- B-Chips can't be earned in game, so the amount on hand is calculated exactly.
- Monthly Card: 330 up front + 60 a day for 30 days + 500 for every 15 days claimed = 3,130, less 500 per missed bonus.
- Battle pass: Knight 600 B-Chips, Paladin 1,280 (fan guide, unconfirmed). What each gives isn't in the app yet.
- Equipment bundles: weekly 300 B-Chips (2 Focused cards), monthly 1,980 (10 cards + 680 Crystals). The form warns on a repeat within the period or going below zero, but still saves.
- Patches are about 8–9 weeks since part 2 (6 before).

## Arknights: Endfield

- Origeometry converts to 75 Oroberyl or 25 Arsenal Tickets; 500 Oroberyl or 198 tickets per pull. Headhunting and Arsenal are shown separately.
- Bond Quota: 25 per Chartered HH Permit, shown on its own.
- Next-banner extras on the Pulls tab: the 10-pull bundle, HH Dossier (10 pulls locked to the next banner), 5 banner pulls in the AIC Quota Exchange, and the 3-day login event (2 / 4 / 5 by days waited).
- The per-banner 10-pull bundle is one item whose name is typed each time.
- Protocol Flow Bundle: 10 Temp HH Permits + 1,980 Arsenal Tickets.

## Arknights

- 1 Originite Prime = 180 Orundum, 600 per pull. Store prices are USD, converted at the day's rate.
