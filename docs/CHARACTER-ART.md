# The banner at the top of a character's page: guide

How Genshin's were sourced, built and tuned, and what another game needs for the same. Written 2027-01-01, with ZZZ next. Facts about Genshin's pictures are in [LOADOUTS.md](LOADOUTS.md) ("Files": Namecards, Profile art, Button color), addresses in [REFERENCES.md](REFERENCES.md) ("Banner art"). This is the method, and what's easy to get wrong.

## What it's made of

From back to front, in a box at least 130px high and at most 960px wide:

1. **Background** (`cards/<name>.webp`): wide art that belongs to the character. Fills the box, centered, the rest is cropped.
2. **Fade:** none on the left, darker toward the right, where the button is. One setting for everyone.
3. **The character** (`profiles/<name>.webp`): cut out, no background, head and chest in sight. Eyes 74px from the left and 63px from the top, about 21px from eyes to chin. Hats and hair may stick out up to 10px above the box.
4. **Name and number of builds**, always starting at the same place (148px), on every page. White with a dark outline, since a sleeve or weapon can be behind it.
5. **The button**, in a color taken from the background.

The same box is on the pages for saving, equipping and swapping, so nothing jumps.

## Where it is in the code

| What | Where |
|---|---|
| The box | `<header>` in `src/ui/CharacterBuilds.tsx`. It appears by itself when a character has a picture in `cards/`; without one in `profiles/`, the small portrait stands there |
| The character in it | `ProfileArt` in `src/ui/CharacterTiles.tsx` |
| Looks | `.character-head.art`, `.profile-art`, `.character-page` in `src/index.css` |
| Finding pictures by name | `src/games/gear/art.ts`, file names by `artkey.ts` |
| Placement, cut-off ones, colors | `faces`, `cutOff`, `colors` in the game's settings (`src/games/gear/<game>.ts`, explained in `types.ts`) |
| What gets fetched | `wanted` in `scripts/gear/<game>.ts` |
| Fetching, the cut-off check, colors | `savePictures` and `pickColors` in `scripts/gear/frame.ts`, `cutAtTop` in `parse.ts`, `color.ts` |

Daily, by `gear.yml`. Only missing pictures are fetched, so hand-edited ones stay; delete a file to get it again. The same goes for colors.

### Made for Genshin's pictures: change this first for another game

- **One size for everyone.** Genshin's originals are all 1320px high, with the face at the same size and nearly the same spot. So `faces` only has a position, no size, and the 1320 is written into `index.css` (`223px / 1320`) and `frame.ts` (`FULL_PROFILE`, and the 435 in the cut-off check). Art without common framing needs a size per character too. Put it in the settings, with Genshin's numbers as they are now, and check that Genshin's pages look the same afterwards.
- `zzz.ts` has `faces: { usual: [0, 0] }`, a placeholder: profile art would be misplaced until that's filled in.
- `updateZzz` doesn't call `pickColors`, and ignores the cut-off list `savePictures` returns. `genshin.ts` shows both.

## Steps for a game

1. **Look for art on its wiki.** List the files by prefix (`list=allimages`, `aiprefix`) and by category, and count how many characters have each kind. Only what nearly everyone has, newest ones included, is worth building on. Names can differ from ours: a short list by hand (`CARDS_BY_HAND`).
2. **Look at about eight of each kind** side by side: is the background really transparent, is the face in the same spot and size, is anything cut off, would it suit a wide and low box?
3. **Mock up three or four combinations** on real characters, at the real size, before building. Choose light and dark ones, one in white, one with a big hat, one with a wide pose. The user decides from pictures.
4. **Build it for a few**, and let the user look at it in the browser pane. Only then fetch everyone's.
5. **Look at all of them** on one sheet, and fix the odd ones: a line in `faces`, or an edited picture.
6. **Colors, the updater, tests, docs.** Then the overflow check over the pages (`scripts/ui/overflow-check.js`), also at phone width.

**Sizes:** twice as large as shown, for sharp screens, and not more. Genshin: backgrounds 840px wide (all there is), characters 446px high for 223px. The wiki scales them down itself (`/scale-to-width-down/840` or `/scale-to-height-down/446`, `format=webp`). Add up the total before fetching: Genshin's characters came to nearly 8 MB. Each is loaded only when shown.

**To compute a placement:** find the eyes and the chin in the original. The scale is 21 divided by the distance between them, times two in a file saved at double size. Then put the eyes at 74 and 63.

## What was tried, and how it ended

Don't offer these again without a new reason.

| Tried | Result |
|---|---|
| Square portrait in front | Cuts off hats and hair. Full art looks far better |
| Character fading out at the bottom | Worse than standing on the box's edge |
| Mirroring the background to fill more width | Great on some, terrible on others |
| Stretching the background past 960px | Gets soft, so the page is kept narrower |
| Stronger fade | Dull on some characters |
| No fade | The button blends in |
| Fading to cream, like the game | Too bright on a dark page |
| Settings per character for the fade | Not wanted: one setting that works for all |
| Stronger shadow around the character, or a light edge | A smudge on light cards, a halo around hair |
| Moving the name to make room | No: it stays in the same place on all pages |
| The most common color, without weighting its neighbors | Landed at the edge of a hue. `color.ts` weights them, and gives everyone the same lightness so the text is readable |

**Easy to miss:**
- Node can't read WebP: the updater measures a PNG copy.
- An unusual picture must not stop the daily job. Then it counts as cut off, or the color stays the element's.
- A picture that's flat at the top must not stick out of the box. That's what `cutOff` is for.
- Details under the name look like glitches (a sparkle, fingertips at the edge). Move the character so it looks intended, or remove them.
- On phones the button moves below the name and covers what's there.
- New characters: look at theirs once.

**Made by hand**, for when a game has an odd one: Danica's tray was emptied so it carries her name, by cutting along the tray's outline. The Traveler's three pictures come from one wish picture with both twins: they don't touch, so each connected shape is one of them. A character with a choice of looks gets a picture per look, by the look's name, and one by the character's name until it's chosen.

## ZZZ: what art there is

Checked on fandom 2027-01-01, for all 65 agents; eight of them looked at. Use the full name (`full ?? name`), as in `scripts/gear/zzz.ts`.

| File | Who has it | What it is |
|---|---|---|
| `Agent <name> Portrait.png` | All 65 | Full body, cut out. From about 1,200 to 4,400px high, and **no common framing**: face size and position differ for everyone |
| `Mindscape <name> Default.png` | All but Pyrois | Cut out, 1080px high (one 836), 1,512 to 2,584 wide. **All in one color**, dark, close to the agent's own |
| `Mindscape <name> Partial.png` | The same | The same pose, mostly black and white with some color, dressed |
| `Mindscape <name> Full.png` | The same | The same pose in full color, **often barely dressed** |
| `Namecard Background "<title>".png` | By title, not by agent | About 7:1 to 10:1, too wide and low. Which belongs to whom wasn't looked at |

**Suggestion to start from, not decided:** the Portrait in front, and Mindscape Default behind it. It's wide, and already in one color, like a backdrop. It's cut out too, so it needs a color or pattern below it, and Pyrois needs something else. Alternatives: Partial behind, or no figure behind at all, only the attribute's color with a pattern.

- **Mindscape doesn't work as the character in front:** several lie down, face away or are upside down.
- **Full isn't a good fit for this site**, because of the clothes.
- **The main work is placing the portraits.** Each needs the position *and* size of the face. Ideas: find the eyes by hand on a sheet with a grid (65 once, then one or two per version), or search each portrait for the agent's small round icon at several sizes and check the result by eye. New agents need an answer too: until someone has looked, show the small portrait.
- Agents with masks, helmets or animal heads have no eyes to go by: use the middle of the face and compare the size by eye.
- The button colors could come from Mindscape Default, since it's one color. Try them next to the attribute colors first.
- Only eight were looked at, so check all 65 for cut-off heads and backgrounds that aren't transparent.
