# Overview: how its views work

The Overview has views to switch between: Spending (always the one it opens on) and Events. What the Events view shows and why is in [EVENTS.md](EVENTS.md), "On the Overview". This is what any view needs.

## Adding a view

All in `src/ui/HomePage.tsx`, with the view's own parts in a file like `OverviewEvents.tsx` and its rules in `src/calc/`, with tests.

1. Add it to `VIEWS`. The open view is in the address (`/?view=events`), so going back from a game returns to it.
2. Put its top text in `.view-tops`, `inert` while another view is open. All the texts share one spot, as tall as the tallest, so **the cards don't move when switching**. That's a must. A long text makes the gap bigger in every other view, on phones most of all, so keep it to about four lines.
3. Return its card for each game where the cards are made. Card order and dragging come with it: the order is shared by all views.
4. Header buttons for one view only: hide them with `inert` too, so they keep their space.

## What worked, and what didn't

- **At a glance first.** Show what needs doing and leave out what's done. Around 8 cards should fit on a desktop screen, but information goes before a tidy layout.
- **Parts of a card get a dashed line between them**, also when they're one row each. Mixing kinds of things in one part was misread: a shop next to a weekly looked like the weekly's shop.
- **Folds only from three items.** Opening one to see a single thing is a wasted click. Choose folded or not when the cards load, never while the user is clicking.
- **Time left:** blue is fine, orange is soon, red is the last day, grey hasn't started. Grey for running events was confusing.
- **Buttons on a row** show on hover, and always on touch screens. Anything that makes a row disappear needs `UndoBar`, which closes by itself.
- **Text wraps rather than sticking out**: see "Conventions" in [CLAUDE.md](../CLAUDE.md), and run `scripts/ui/overflow-check.js`. It doesn't open dialogs.

## Testing

- `eventcards.ts` takes the time as a number, so a test can look at any day. Patch ends are the busiest: many events end at once.
- Blank page in the dev server with "not defined" or "does not provide an export" while the tests and build pass: it read a file while a script was still writing it. Save the file again and reload. Scripts that edit code should write a copy and rename it.
