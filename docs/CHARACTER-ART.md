# The banner at the top of a character's page: guide

How Genshin's were sourced, built and tuned, and what another game needs for the same. Written 2027-01-01, with ZZZ next. Facts about Genshin's pictures are in [LOADOUTS.md](LOADOUTS.md) ("Files": Namecards, Profile art, Button color), addresses in [REFERENCES.md](REFERENCES.md) ("Banner art"). This is the method, and what's easy to get wrong.

**The plan for every game with character pages (2027-01-02):** the large size, where its art allows it. The head, from hair to chin, fills the height of the box, and hats, horns and ears stick out above it. ZZZ had it first; tried on Genshin from mockups, it was clearly better than the smaller size there.

## What it's made of

From back to front, in a box at least 130px high and at most 960px wide:

1. **Background** (`cards/<name>.webp`): wide art that belongs to the character. Fills the box, centered, the rest is cropped.
2. **Fade:** none on the left, darker toward the right, where the button is. One setting for everyone in a game (`--banner-fade`; a game's look can have its own).
3. **The character** (`profiles/<name>.webp`): cut out, no background, head and chest in sight. Eyes 82px from the left and 68px from the top, about 27px from eyes to chin, so the hair starts about 4px below the box's edge. Hats, horns and ears stick out above it, whole: "What sticks out" below.
4. **Name and number of builds**, always starting at the same place (`--name-at`, 170px), on every page. White with a dark outline, since a sleeve or weapon can be behind it.
5. **The button**, in a color taken from the background.

The same box is on the pages for saving, equipping and swapping, so nothing jumps.

## What sticks out

**Decided by the user (2027-01-02), from mockups:** what sticks out is never cut or faded at the tip, and has its own space: the team's cards and the link back start where the character's name does, so left of them it's free. No extra gap above the box.

- **In a team:** the cards fill the rest of the width, with "Show shared artifacts" below the beta switch. A team that isn't full has its free places at the left, so the cards still end below the switches, and its name starts with the first card. They're in front of the art, so whatever reaches further right (a hand, a weapon) goes behind them.
- **Without a team:** the link back stays at the left, where people look for it, unless the art reaches it (over 25px high in the first 110px). Then it starts where the name does, in front, with an outline so it stays readable. Nobody has to keep a list: `scripts/art/outlines.py` measures every picture in both games, daily, and `linkMakesRoom` in `src/games/gear/outline.ts` decides, also counting what's kept inside by hand. Run the script after changing a picture or `faces`. For everyone at the name was tried first: in the middle of the page for no visible reason. About 60px fit below the page's tabs. Who's taller has `room` in `sticksOut`: that much more space above the box, only for them and only here.
- **Narrower windows:** below 945px the names go below the portraits, still beside the art. Below 540px the cards take the whole width and cover what sticks out. These go by the window's width, not the page's: the page gets wider again when the sidebar moves to the top (810px), and the cards jumped back and forth.
- **Not all or nothing:** hair and ornaments can stick out while an arm or weapon stays in. `sticksOut` in `genshin.ts` has `from` and `until` (pixels from the box's left edge) and `high` (pixels above it). Odette's hairpiece is out and her arm behind her head is in, which looks natural.

**Where Genshin's whole tops come from:** `<name> Profile.png` is cut off at the top, about 25px above the box. But it's cut out of `<name> Portrait.png`, the whole drawing (some on white, in all sizes). `scripts/art/genshin-tops.py` finds the one in the other and adds the missing part: 143 pixels of the file for everyone it did, written in `genshin-tops.json`. All 40 that were cut off matched with 0.93 or more, without a visible seam.

**New characters**, daily (`gear.yml`), by careful rules. They stick out by themselves only if all of this is true, and otherwise stay inside the box (`genshin-cutoff.json`). Either way there's an issue to look at them:
- The whole drawing matches (0.9 or more).
- It isn't cut off in there too.
- It's at most 60px above the box.
- It doesn't go on past 236px from the left, where it would be cut off at the side.

To let someone out by hand: take them out of `genshin-cutoff.json`, and if needed add a line in `sticksOut`. To keep someone in: add them there.

### The other layouts, in case this one has a problem

Mocked up the same day with the 26 who stick out most. Heights above the box: Kachina, Iansan, Aloy and Clorinde 76 to 79px, Raiden 74, Navia 65, Lauma, Gaming and Itto about 62, Tighnari, Columbina and Cyno 52 to 56, everyone else 40 or less.

| Layout | How it was |
|---|---|
| Cards and link at the left as before, normal gap (16px) | The art covers letters of the first member's name for about five characters, all of it for Kachina and Iansan. Under the link, nearly everyone covers part of it |
| The same with a 44px gap for everyone | Free for all but seven, who only touch the card's lower edge, except Kachina, Iansan (would stay inside) and Clorinde. Limit for new ones: the lower edge of a two-line name on the card, 60px above the box. Costs space on every page |
| With a gold line in that gap | One of the ruled lines with ornaments, as wide as the cards, centered in the gap and behind the character. Made the gap look deliberate |
| Clorinde behind the cards and the link | Good behind the cards. Behind the link, its text was hard to read on the white feather: needs an outline |
| The seven tall ones placed 8 to 18px lower | Fits, but not wanted: the face being right matters more |
| No gap at all | Covers the first member's name |
| Tips faded out | Not wanted: whatever sticks out is whole |

## Where it is in the code

| What | Where |
|---|---|
| The box | `<header>` in `src/ui/CharacterBuilds.tsx`. It appears by itself when a character has a picture in `cards/`; without one in `profiles/`, the small portrait stands there |
| The character in it | `ProfileArt` in `src/ui/CharacterTiles.tsx` |
| Looks | `.character-head.art`, `.profile-art`, `.character-page`, `.beside-art` in `src/index.css` |
| Finding pictures by name | `src/games/gear/art.ts`, file names by `artkey.ts` |
| Placement, who stays in, added tops, colors | `faces`, `cutOff`, `tops`, `sticksOut`, `colors` in the game's settings (`src/games/gear/<game>.ts`, explained in `types.ts`) |
| What gets fetched | `wanted` in `scripts/gear/<game>.ts` |
| Fetching, the cut-off check, colors | `savePictures` and `pickColors` in `scripts/gear/frame.ts`, `cutAtTop` in `parse.ts`, `color.ts` |

Daily, by `gear.yml`. Only missing pictures are fetched, so hand-edited ones stay; delete a file to get it again. The same goes for colors.

### Made for Genshin's pictures: change this first for another game

- **One size for everyone.** Genshin's originals are all 1320px high, with the face at the same size and nearly the same spot. So `faces` only has a position, no size, and the 1320 is written into `index.css` (`286px / 1320`) and `frame.ts` (`FULL_PROFILE`, and the 379 in the cut-off check: how far left of the face the box starts). Art without common framing needs a size per character too. Put it in the settings, with Genshin's numbers as they are now, and check that Genshin's pages look the same afterwards.
- `zzz.ts` has `faces: { usual: [0, 0] }`, a placeholder: profile art would be misplaced until that's filled in.
- `updateZzz` doesn't call `pickColors`, and ignores the cut-off list `savePictures` returns. `genshin.ts` shows both.

## Steps for a game

1. **Look for art on its wiki.** List the files by prefix (`list=allimages`, `aiprefix`) and by category, and count how many characters have each kind. Only what nearly everyone has, newest ones included, is worth building on. Names can differ from ours: a short list by hand (`CARDS_BY_HAND`).
2. **Look at about eight of each kind** side by side: is the background really transparent, is the face in the same spot and size, is anything cut off, would it suit a wide and low box?
3. **Mock up three or four combinations** on real characters, at the real size, before building. Choose light and dark ones, one in white, one with a big hat, one with a wide pose. The user decides from pictures.
4. **Build it for a few**, and let the user look at it in the browser pane. Only then fetch everyone's.
5. **Look at all of them** on one sheet, and fix the odd ones: a line in `faces`, or an edited picture.
6. **Colors, the updater, tests, docs.** Then the overflow check over the pages (`scripts/ui/overflow-check.js`), also at phone width.

**Sizes:** twice as large as shown, for sharp screens, and not more. Genshin: backgrounds 840px wide (all there is), characters 572px high for 286px. The wiki scales them down itself (`/scale-to-width-down/840` or `/scale-to-height-down/572`, `format=webp`). Add up the total before fetching: Genshin's characters came to nearly 12 MB. Each is loaded only when shown.

**To compute a placement:** find the eyes and the chin in the original. The scale is 27 divided by the distance between them, times two in a file saved at double size. Then put the eyes at 82 and 68.

## What was tried, and how it ended

Don't offer these again without a new reason.

| Tried | Result |
|---|---|
| Square portrait in front | Cuts off hats and hair. Full art looks far better |
| Character fading out at the bottom | Worse than standing on the box's edge |
| Mirroring the background to fill more width | Great on some, terrible on others |
| Stretching the background past 960px | Gets soft, so the page is kept narrower |
| The smaller size (face 21px, Genshin until 2027-01-02) | Faces hard to make out, and mostly clutter gained at the bottom |
| Stronger fade | Dull on some characters |
| Fading to the page's color, from early on | Fog over half the art, once Genshin's page was gray-blue. Near-black, only near the button, keeps the art's colors |
| No fade | The button blends in: about 15 of Genshin's 125 namecards are as light as its cream button |
| Fading to cream, like the game | Too bright on a dark page |
| Settings per character for the fade | Not wanted: one setting that works for all |
| Stronger shadow around the character, or a light edge | A smudge on light cards, a halo around hair |
| Moving the name to make room | No: it stays in the same place on all pages |
| The most common color, without weighting its neighbors | Landed at the edge of a hue. `color.ts` weights them, and gives everyone the same lightness so the text is readable |

**Easy to miss:**
- Node can't read WebP: the updater measures a PNG copy.
- An unusual picture must not stop the daily job. Then it counts as cut off, or the color stays the element's.
- A picture that's flat at the top must not stick out of the box. That's what `cutOff` is for. It can also be set by hand, like for Prune: only a bit of her hammer stuck out, over the gold corner.
- Pictures fade out at their right end. Above the box that looks like a smudge, so Genshin's only stick out in the first 236px (`genshin.css`).
- Details under the name look like glitches (a sparkle, fingertips at the edge). Move the character so it looks intended, or remove them.
- On phones the button moves below the name and covers what's there.
- New characters: look at theirs once.

**Made by hand**, for when a game has an odd one. Genshin's are all in `scripts/art/genshin-profiles.py`; after changing the size, run it again. What's behind the name or cut by the box's edge can often go without anyone noticing, and then there's room to center the character: Ineffa's spear (also 10% larger), Escoffier's forearm and knife, Aether's raised arm. Danica's tray was emptied so it carries her name, by cutting along the tray's outline. Where the name starts and how large she is decide whether it sits on the tray, so look at her after changing either. The Traveler's three pictures come from one wish picture with both twins: they don't touch, so each connected shape is one of them. Lumine's sparkles are above the name on all three. A character with a choice of looks gets a picture per look, by the look's name, and one by the character's name until it's chosen.

## ZZZ: what art there is

Checked on fandom 2027-01-01, for all 65 agents; eight of them looked at. Use the full name (`full ?? name`), as in `scripts/gear/zzz.ts`.

| File | Who has it | What it is |
|---|---|---|
| `Agent <name> Portrait.png` | All 65 | Full body, cut out. From about 1,200 to 4,400px high, and **no common framing**: face size and position differ for everyone |
| `Mindscape <name> Default.png` | All; Pyrois has two, `Pyrois (Belle)` and `Pyrois (Wise)` | Cut out, 1080px high (one 836), 1,512 to 2,584 wide. **All in one color**, dark, close to the agent's own |
| `Mindscape <name> Partial.png` | The same | The same pose, mostly black and white with some color, dressed |
| `Mindscape <name> Full.png` | The same | The same pose in full color, **often barely dressed** |
| `Namecard Background <short name>'s Namecard.png` | All 65 (Sunbringer: "Sunbringers'", Pyrois: one with Wise, one with Belle) | 7:1 to 10:1. **The agent again, on plain dark gray.** A second one, named in the infobox (`namecard`), is the same in color on white |
| `W-Engine <name>.png` | All 65: the infobox names their signature one (`w-engine`) | Cut out, 400x400. An object that stands for the agent: a shark, a shrine, a birdcage |
| `Faction <name> Icon.png` | All 65 (`faction` in the infobox; Cunning Hares: "Gentle House") | Emblem, 220 to 450px, shared by everyone in it. A few are plain white or have a background |

**Decided by the user (2027-01-01), from mockups:** the Portrait in front, Mindscape Default behind it, on a gradient in the agent's colors. The gradient colors the whole picture, which is what makes it work; that the figure is dark and hard to read is fine, since players know the silhouettes. Also mocked up, not chosen: the faction's emblem, the signature W-Engine in one color, and in full color with the name in big letters.

**Everyone has theirs since 2027-01-01.** `scripts/art/agent-art.py` (explained at its top) makes it all:

- **The agent** (`profiles/`): unlike Genshin's, the portraits are cut and scaled beforehand, so nobody needs a line in `faces`.
- **How large** (asked for by the user, 2027-01-01): as in the game's character select, everyone fills the banner's height, without an empty top third. So the whole head, from the hair to the chin, gets the same share of it, within limits that keep faces about the same size. `chin` is the face's size in the official icon; the hair is measured in the portrait. Exceptions have a `grow` in `agent-art.json`: larger for the big ones (Ben, Pan Yinhu, Manato), smaller for Zhao.
- **The name** is at the same place for every agent, the same as in Genshin.
- **Sticking out:** whatever can sticks out above the box (asked for by the user), up to 36px, or 50 (`above`) like for Ben's weapon. What would be cut off flat even so (umbrellas, Norma's hat) ends at the box instead. Those limits are from when the link back was above the art: since 2027-01-02 about 60px would fit ("What sticks out").
- **Left to right:** with hair or a weapon on the right only, centering the face leaves a hole on the left. So whoever has more space there than before their name is moved to the left by half the difference (`lopsided`).
- **By hand, where it looked better:** left out (`hide`) are the ghost beside Miyabi, the barrel behind Ellen, a gun beside Starlight Billy, and Remielle's wings: only their machinery would be in sight, no feathers.
- **Mindscape Default** (`cards/`), always shown 780px wide, from the right (`.cut-out-card` in `index.css`). Where it's cut off flat at the left, it fades in.
- **Three colors** (`zzz-backdrops.json`): the gradient's dark edges, in the hue of the art's left part, its bright middle, and the buttons. Picked from the Mindscape art; changes by hand are kept. The first six were picked by hand.
- Together about 8 MB, as much as Genshin's. Loaded only when shown.

**A new agent gets theirs by itself.** The daily job (`gear.yml`) runs the script for whoever has none:

- **Finding the face** (`scripts/art/findface.py`): the game's square icons are cut from the portraits, nearly always at the same size, some tilted by up to 25 degrees. So the script looks for the icon in the portrait, and the face is at about the same place in every icon. Tried on the 65 placed by hand: all found, 9 in 10 within about 4 pixels on the page. The size differs more, since icons show some faces larger than others (Ben, Remielle). The right place scored 0.89 or more, wrong ones (other agents' icons) 0.71 or less; below 0.8 it isn't used.
- **When something fails**, the page shows the next best, and every run tries again:
  1. Face not found: the background and colors, with the small square portrait in front.
  2. No Mindscape art: the plain header, with the small portrait on the attribute's color.
- **What the user hears:** one issue with links to new banners, to check whenever there's time. Failures go in the usual issue. Art that isn't on the wiki yet is only mentioned after a week.
- **Correcting one:** change their line in `agent-art.json` (`grow` for the size), take out `found`, run the script with their name, and look at the result.

**Pyrois** is the player's stand-in, so the player chooses Belle or Wise (`looks` in `zzz.ts`, as for Genshin's Traveler). That changes the art on the page; the small portrait stays Pyrois'. Mindscape art is under `Mindscape Pyrois (Belle)` and `(Wise)`. There's no cut-out picture of them together facing us, only chibis and a poster where the sibling stands with their back to us, so the script puts two portraits together (`behind`). Until one is chosen, Pyrois stands there alone, with Belle's Mindscape.

What was learned on the way:
- **Mindscape doesn't work as the character in front:** several lie down, face away or are upside down.
- **Full isn't a good fit for this site**, because of the clothes.
- Agents with masks, helmets or animal heads have no eyes to go by: use the middle of the face and compare the size by eye.
- Finding 60 faces took two rounds: everyone on a sheet with a coarse grid to find the heads, then each head enlarged with a fine one.

## ZZZ's square portraits (lists of agents)

Larger faces than Genshin's, since the game's character select is zoomed in a lot, but not as far as the game (user, 2027-01-01). The wiki's icons are the right art but leave some small or low in the frame, so `scripts/art/agent-tiles.py` cuts them closer. How close comes from the game's own select pictures (`IconRoleSelect` on Nanoka, see [REFERENCES.md](REFERENCES.md)), checked against the game: all 65 agents have the same art there as in our icons. Players with an outfit see another picture in the game; we show the default.

New agents are done by the daily job; until the game's picture is there, they have the whole icon. To correct one: their `[left, top, side]` in `agent-tiles.json`, then run the script with their name.
