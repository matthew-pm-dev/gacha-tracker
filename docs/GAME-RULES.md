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
- Headhunting: 6★ within 80, the featured one within 120 on one banner, once. The free 10-pull after 30 pulls (reruns: after 30, 60 and 90) neither counts toward these nor uses them up. The Dossier's 10 pulls do count, on the next Chartered banner only. (Wiki, checked 2026-12-30.)
- Bond Quota: 25 per Chartered HH Permit, shown on its own.
- Next-banner extras on the Pull savings tab: the 10-pull bundle, HH Dossier (10 pulls locked to the next banner), 5 banner pulls in the AIC Quota Exchange, and the 3-day login event (2 / 4 / 5 by days waited).
- The per-banner 10-pull bundle is one item whose name is typed each time.
- Protocol Flow Bundle: 10 Temp HH Permits + 1,980 Arsenal Tickets.

## Arknights

- 1 Originite Prime = 180 Orundum, 600 per pull. Store prices are USD, converted at the day's rate.

**Headhunting** (checked 2026-12-27 against the wiki's `Headhunting/Banners` page and the rule texts in the game's data; not in game yet; 150 and 120 checked again 2026-12-28)
- Base rates 6★ 2%, 5★ 8%, 4★ 50%, 3★ 40%. After 50 pulls without a 6★, each pull adds 2 points, so 6★ by pull 99. A 5★ or better within the first 10 pulls of each banner, once.
- Usually 3 to 5 banners run at once: one standard and one kernel always (each changes every two weeks, on different days), plus event banners.

| Banner | Featured | Guarantee on that banner | 6★ pity |
| --- | --- | --- | --- |
| Standard | two 6★ (25% each of 6★s), three 5★ (half of 5★s) | after 150 pulls without either, the next 6★ is one of the two; after 300 it's the other. Once per banner | shared (A) |
| Event (the wiki's "Limited-Time": one new or rerun operator) | one 6★ (50%), 5★s share half | after 150 without it, the next 6★ is the featured one; once | shared (A) |
| Joint Operation | four 6★ and six 5★, nothing else of those rarities | none | shared (A) |
| Orienteering | the player picks three of six 6★ and three of six 5★; no other 6★s, 60% of 5★s | none | shared (A) |
| The Front That Was | three 6★, no others; 60% of 5★s | none | shared (A) |
| Kernel | two 6★ (25% each), three 5★ (half) | same as Standard | shared (B) |
| Kernel Locating | the player picks two of twelve 6★ and three of twenty-four 5★ | none found | shared (B) |
| Limited | two 6★ (35% each), one of them limited; returning limited ones can have 5x weight | the limited 6★ is given at 300 pulls, once, without touching pity | its own, never carried |
| Crossover (collab) | one 6★ | the 6★ within 120 pulls; since November 2026 again after each one | its own |
| Celebration, and Celebration - Kernel | pool of listed 6★s | the first 6★ is one the player doesn't own | its own |

- **Spark shop (Limited only):** each pull gives one Headhunting Data Contract. The rate-up 6★s cost 300, the 5★ 75, and older limited operators of the same series 300, or 200 once they are about 4 years old (Festival: 5). Celebration's shop leaves out the operator of the banner just before. What's unspent is converted when the banner ends. This is separate from the limited operator given at 300 pulls: 300 pulls give both that one and 300 to spend.
- Not in the app: Starter's (20 pulls, new accounts) and Returning (returning players), as they depend on the account.
- Kernel Headhunting Permits only work on group B's banners; Orundum works on all.
- Pity is shared inside group A and inside group B, never between them.
