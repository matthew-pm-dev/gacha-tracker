# Giving a game's page its own look: guide

For making another game's pages look like their game. Written 2027-01-02, right after the first one went live: Genshin's Loadouts tab. How that one looks and why is in "Genshin's look" in [LOADOUTS.md](LOADOUTS.md); this is what to reuse and what to watch for. One game is little to go by: take the advice as a starting point, not as rules.

**In short:** the page's structure stays shared, and a game's look is one stylesheet that only counts while that game's page is open. Pick one grounded color, one accent and one or two telltale shapes from the game. Put them on the few boxes that matter, and keep everything that's read plain. Decide with mock-ups on the real page, a few at a time.

## Before designing

1. **Publisher's rules** ([FAN-CONTENT.md](FAN-CONTENT.md)): logo, art, fonts. No font files from games, logos unaltered.
2. **Look at real screens of the game**, at full size, and a clip or two. Web pictures are small and often years old. Ask the user for them, and whether there's research on that game already.
3. **Find the telltale element.** What makes it recognizable with the logo covered? In Genshin: plain flat boxes with all ornament on the edge, and a four-pointed star everywhere.
4. **Find where the game is dark.** Our site is, most of Genshin isn't. Its newer Stygian Onslaught menus had done the translation already: cream goes from being the page to being the accent.
5. **List what has to keep its meaning** (next part), and check the game's colors against it.

## What a look may not change

- **Function comes first.** It's a tool that's used next to a game. A look may not add clicks or hide anything, or make something harder to find.
- **Colors with a meaning:** warnings, done, rarity, beta, recommended stats. A look may change the shade, not the meaning. That decided several things in Genshin:
  - The gold of its lines is paler than the yellow for "ends soon".
  - An off piece marked in orange read as a 5★. It has its set's own color now, kept away from the 5★ gold.
  - Beta's pink tint clashed with a page in the element's color (and is close to Electro's purple). It became a thin pink line along the top.
- **Element and role at the bottom right of a portrait, near the name,** even if the game has them elsewhere, because that's quicker to scan. Only a good reason in a game's style should break it. (ZZZ has the attribute left and the specialty right, as in its game.)
- **A character's color in their name and portrait:** the quickest way to find someone. Rarity colors say nothing when nearly everyone is the top rarity.
- **Calm.** Nothing moves by itself. Short reactions to a click or the mouse are fine, and off with reduced motion.
- **Dark stays dark.** One bright thing per page at most (the game's "selected" color, or the main button).

## How it's built

| Part | Where | For another game |
|---|---|---|
| Switch | `look` in the gear settings (`src/games/gear/types.ts`) | Add its name to the type and the settings |
| Loading | `STYLES` in `src/ui/looks/looks.tsx` | One line. Loaded with the tab, so other pages don't carry it. If it fails, the tab works in the usual look |
| Styles | `src/ui/looks/<game>.css` | New. Everything inside `:root[data-look='<game>']` |
| Character's color | `--look-el` on the root, set by `PageLook` | As it is, from `--el-<element>` in `index.css` |
| Overlay | `floating.ts` copies `data-look` to its page | As it is, but it has no `main`, so its styles go under `body.floating` |
| Pictures | `src/assets/gear/<game>/look/`, `src/assets/logos/`, `src/assets/fonts/` | New, small. Fonts with their license file beside them |

- **No game-specific markup.** Genshin's look needed next to none: nearly everything is done with styles on what was there. If a part needs a hook, add something neutral that says what it *is* (`data-off`, `data-idle`, `data-stars`), not how it should look.
- **`:root[data-look]` at the front makes the styles strong,** so they win from `index.css` without tricks. Among themselves they can still trip over each other: a general rule (`main .build .primary`) also hit a small checkmark button, and two rounded corners and an inner line were lost that way. Compare with the mock-up at the end.
- **Don't use one game's stylesheet in another's.** If a second game needs the same thing, move it somewhere shared then, with a neutral name.
- **Outside Loadouts there's no switch yet.** `look` is a gear setting and `PageLook` is only on that tab. For other tabs it has to move up to the game's settings. Sidebar and sharing bar are outside `main` and keep the app's usual look.

### Tricks worth reusing

- **Ornaments are drawings inside the stylesheet** (SVG in a `url("data:…")`), used as a `mask` over a background color: sharp at every size, no extra files, and recolored in one place.
- **Lines with special corners:** `border-image` with one small drawing, on a `::before` with `pointer-events: none`. The box keeps its own border and size.
- **Corner brackets:** one `::after` with four masks.
- **Fading from one character's color to the next:** `@property --look-el` registers it as a color, so the browser can fade it. Then it rests.
- **Evening out colors:** `oklch(from var(--el) …)` changes brightness, color and hue apart from each other.
- **Tighter spacing:** the equip page shrinks to fit the window (`useFit.ts`). Ornament needs room, so check the page at 1920×900 or so.

## What we learned about the design

**Color**
- **Grounded base, color as an accent.** Tinting whole windows in the element's color was too intense, and so was a colored title band. What works: one neutral window color, and the element as light: a glow at the page's edge, a soft shine at the top of a window, a hint in the border.
- **The accent stays the same everywhere.** Gold lines that changed with the element looked worse than gold that never changes.
- **Mixing a color into the base fails for some:** in blue slate, red turned plum and yellow gray. If a tint is needed, turn the base's hue at the same brightness and strength.
- **The same strength doesn't look the same.** Red, yellow and green look louder than blue, and opening such a character felt like a flash. Turn each one down by eye, side by side. Less color at the same brightness makes red salmon, so make red darker too. Names and icons keep the full color.
- **Look at the loudest and the palest side by side,** and at all of them in one grid. One character on their own always looks fine.

**Ornament**
- **On everything, it means nothing.** The gold line is on builds, the filter and slots that aren't found yet, not on teams or the sharing box. That also keeps builds and teams apart at a glance.
- **Two layers of lines read better than one.** A plain edge with the ornamental line inside it worked. The ornament as the box's own shape felt off, because the shine inside no longer met the background. It did work with a title band, which is an option for a game that needs stronger headings.
- **The game's own buttons can be too bold here.** They're made for a screen with a few large things. Genshin's big graphic at the left end of a button stood out too much on a page full of builds.
- **A subtle difference is enough** for something that should be noticed only when needed (off pieces): felt more than seen. It should never be the brightest thing.

**Text**
- **A game-like font for headers and names only.** Everything that's read stays in the plain one.
- **Test fonts with real names and numbers,** on the real page. One had a 3 that looked like a 5, others were too compact or too plain. Check the numbers' style (`lining-nums`) and size (`size-adjust`).
- **Words shouldn't suggest an order** when any order works, such as "start with the flower".

**Icons and buttons**
- **An icon with too much space beside its word makes the word look off center,** even when the two together are centered. Put them close together, so they read as one.
- **Rounded letters with tails (q, p) look low** above a button's curve: 1px higher than the real middle looked right.
- **Measure first, then look.** `scripts/ui/align-check.js` finds what's really off; what still looks off after that is an illusion, and needs a fix by eye.
- **Mouse over may not look like "on".** A favorite's star that turned too yellow on mouse over looked pinned.
- **Look up how the game reacts to a click,** from a clip, frame by frame. The favorite's star (shrinks, comes back in its new color, 0.25 s) came from there, and the mouse-over effect was derived from it.

## Order that worked

1. **Three clearly different mock-ups** of the real page, with a small bar to switch between them and today's look. Then keep the best one's layout and bring in parts of the others.
2. **Small rounds:** two to four versions, each with one thing changed, named (2a, 2b) so they're easy to talk about. Say which one you'd pick and why.
3. **Then the parts that are easy to forget:** empty and missing states, equipping, the overlay, teams, dialogs, beta mode, narrow screens, the palest and loudest character.
4. **Logo, font and evening out colors last,** once the rest stands.
5. **A short plan for the real build, then build it once** in `looks/`, and delete the mock-ups.
6. **Stop there.** Small tweaks go on forever: put it live, and collect the rest from using it.

**The mock-ups themselves:** a stylesheet per version on the running app, switched by an attribute on the root, in a branch and worktree of its own. That's much closer to the real thing than a separate page, and most of it carries over. Use made-up builds in a database of their own: a dev server on another port (or `127.0.0.1` instead of `localhost`) has its own data, so the real test data isn't touched. Show states that are hard to get to as pictures.

## Before it's done

- Mock-up and real page side by side, every screen of the tab: list, character, adding one, saving, equipping, swapping, teams, windows, overlay.
- All elements, a character without art, a build with an off piece and an empty slot, a used build, a beta build.
- `scripts/ui/overflow-check.js` at every width, `scripts/ui/align-check.js` on every screen.
- Another game's tab and another page right after this one: nothing of the look may stay behind.
- Reduced motion. No errors in the console. Tests, lint and a build, and on the live site: fonts, logo and pictures load.
- A try in the real game, overlay on top.
- Write down what lasts in the tab's doc, and what the next game can use here.

## The next games

- **ZZZ** has the same Loadouts tab, so most of Genshin's list of things to style applies. Slanted portraits are the intended look for its character panel. Its selected color, a yellow to green, needs to lean to lime to stay apart from our warning yellow. Its heavy font is tiring: titles, buttons and numbers only. What's settled there already, and what its tab has that Genshin's doesn't: "For the UI session" in [LOADOUTS-ZZZ.md](LOADOUTS-ZZZ.md).
- **Arknights** is the opposite of Genshin: panels are never empty, with textures, faint large symbols and tiny print in layers. Put the layers behind titles and edges, and keep the area behind text and numbers calm. It has no Loadouts tab, so it needs the switch for other tabs first (see "How it's built").
- **HSR, Endfield, HI3:** start at the top of this page.
