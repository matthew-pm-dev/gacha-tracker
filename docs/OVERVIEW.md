# Overview: how its views work

The Overview has views to switch between: Spending (the default) and Events. What the Events view shows and why is in [EVENTS.md](EVENTS.md), "On the Overview". This is what any view needs.

## Adding a view

Mostly in `src/ui/HomePage.tsx`, with the view's own parts in a file like `OverviewEvents.tsx` and its rules in `src/calc/`, with tests.

1. Add it to `OVERVIEW_VIEWS` in `src/games/tabs.ts`, with the game tab it matches. The switcher and the sidebar's icons both come from that list (the icon is that tab's, from `TabIcon.tsx`). The open view is in the address (`/?view=events`), so going back from a game returns to it.
2. Put its top text in `.view-tops`, `inert` while another view is open. All the texts share one spot, as tall as the tallest, so **the cards don't move when switching**. That's a must. A long text makes the gap bigger in every other view, on phones most of all, so keep it to about four lines. On a wide page Spending's fits in three, about as tall as Events' title and three lines.
3. Return its card for each game where the cards are made. Card order and dragging come with it: the order is shared by all views.
4. Header buttons for one view only: hide them with `inert` too, so they keep their space.

## Getting to it

The sidebar has an Overview link under the app's name, with an icon for each view. On narrow screens it's the first choice in the dropdown.

The link, the app's name and the dropdown keep the open tab, like switching games does: from a game's Events tab they open the Events view, and from the Events view a game opens on its Events tab. A tab with no matching view opens Spending, and the next game opens on that tab again.

## What worked, and what didn't

- **At a glance first.** Show what needs doing and leave out what's done. Six cards should fit on a desktop screen, but information goes before a tidy layout.
- **Three cards in a row at most.** Four looked compressed. With other numbers of games the rows are kept even (`cardsPerRow`): 2 + 2 rather than 3 + 1. Cards never get wider than three in a row are; stretched over the page, the times end up far from their names.
- **Parts of a card get a dashed line between them**, also when they're one row each. Mixing kinds of things in one part was misread: a shop next to a weekly looked like the weekly's shop.
- **Part names are small, all one color, and sit in the dashed lines**, a few dashes in, so they're not in line with the events. Icons and colored bars for each part were tried first: they drew the eye before the events did, which made the cards harder to scan.
- **Folds only when a card is full, and only from three items.** Folding while there was room hid things for nothing, and opening one to see a single thing is a wasted click. Choose folded or not when the cards load, never while the user is clicking.
- **Time left:** blue is fine, vivid green ends within 7 days (so before the same time next week: what to do before a weekly reset), orange is soon, red is the last day, grey hasn't started. Grey for running events was confusing. The green is more vivid than the one for done (`--this-week`, `endsThisWeek`).
- **Buttons on a row** show on hover, and always on touch screens. Anything that makes a row disappear needs `UndoBar`, which closes by itself.
- **No stray clicks to the Events tab:** for 1.5 seconds after marking an event, the links on all cards do nothing (`stopStrayClick` in `HomePage.tsx`). The last entry under an event that's done takes that event's row with it, so the list moves further than expected and a click meant for the next ✓ hit a link. Ending up on another page is disruptive even though it's easy to go back. Buttons, the keyboard and tooltips aren't held up, and a stopped click doesn't restart the time.
- **Text wraps rather than sticking out**: see "Conventions" in [CLAUDE.md](../CLAUDE.md), and run `scripts/ui/overflow-check.js`. It doesn't open dialogs.

## Art behind the cards

One picture per game, the same in every view: `src/assets/overview/<game>.webp`, with the part that stays in view in `src/games/cardart.ts`. `gameCard` (`src/ui/artBackground.ts`) puts it on a card, with a `CardArt` inside that draws it; a new view uses both. Shared snapshots stay plain.

- **It's polish, and reading at a glance goes first.** The dimming (`--art-dim` in `index.css`) is the same on the whole card, because there's text everywhere; a fade to one side, as on the Pull tracker, doesn't work here.
- **The user's choice** (2026-12-28, `CardGraphics.tsx`, setting `cardGraphics`, the same for all views): a Graphics switch above the cards, and a gear with a brightness slider. It starts full, and only goes down: full is the brightest that keeps text readable. The controls sit in the gap above the cards and take no space of their own.
- To change a picture: edit `scripts/art/overview-art.py` and run it. It tones down bright pictures to one level and prints the contrast of the hardest text color with the picture's brightest parts: at least 4.5.
- **What makes a good picture:** one clear shape and calm areas around it. Groups of characters and small details slow down reading, even at good contrast. No titles or logos (crop them off).
- Cards are cut from wide (Spending) to tall (Events, with a large card size), so check both: the subject has to work in each.
- **Very tall cards:** the art grows with the card up to 850px and fades out over the last 150. Chosen by looking at 43 pictures at growing heights (2026-12-28): nearly all still work at 800, pairs and groups lose someone at the sides from about 900, and by 1000 to 1200 many lose half their subject.
- **It holds still when a card gets shorter** (asked for by the user, 2026-12-28): ticking off an event only crops the art at the bottom, because rescaling it each time was jarring. It's fitted to the card again, at once, when the card size setting or the width changes, when the card outgrows it, and on the next visit. When the card is more than a quarter shorter it catches up smoothly. Rules in `src/calc/heldart.ts`.
- Dimmed with the page's color rather than the card's: more of the art shows at the same contrast.

## Testing

- `eventcards.ts` takes the time as a number, so a test can look at any day. Patch ends are the busiest: many events end at once.
- Blank page in the dev server with "not defined" or "does not provide an export" while the tests and build pass: it read a file while a script was still writing it. Save the file again and reload. Scripts that edit code should write a copy and rename it.
