# Banner and version updates: how they work

Genshin, HSR, ZZZ and Endfield update themselves: `scripts/banners/update.ts` runs every day on GitHub
(`banners.yml`), and by hand with `node scripts/banners/update.ts` (add game ids to do only those). It
edits `src/games/pulldata/<game>.json` and `src/games/versions.ts`. If anything changed, the job runs
the checks, saves to `main` and deploys. The rules are in `scripts/banners/parse.ts`, with tests. HI3
has its own updater (`scripts/hi3/`), run by hand. Arknights has no banner list yet.

## Sources

- **Genshin, HSR, ZZZ:** the fandom wiki's page per banner gives dates, rate-ups and what else can drop.
  The in-game notice board checks the end dates of running banners and gives the version that's out.
- **Endfield:** the tables on endfield.wiki.gg, one page per year. The new year's page is picked up by itself.

Addresses and quirks: [REFERENCES.md](REFERENCES.md).

## What it does by itself

- Adds new banners, items and versions. A version is added on its first day, so the Patch field doesn't offer it early.
- Fills in rate-ups that weren't announced yet, and corrects end dates. If the notice board names one other end date, that wins.
- Adds a second-rarity item to `midPool` from the first banner that can give it at random.
- Adds a top-rarity item to `lossOnly` when a limited banner's page lists it and the standard pool doesn't
  have it. It's offered as a quick pick from that day on. ZZZ lets players put some past limiteds in that pool.
- Finds a new weapon's owner: from its wiki page, or the only character that fits.
- Removes or moves a coming banner that the source dropped or moved: nobody can have pulled on it.

## Banner art

The updater lists the pictures that are missing for running and coming banners in `tmp/banner-art-jobs.json`, and
`python scripts/art/banner-art.py --jobs tmp/banner-art-jobs.json` fetches them from the wikis and saves small copies.
A picture that isn't on the wiki yet is tried again the next day, with a plain card until then. After 4 days of a
running banner without one, it's reported.

A game's pictures have the subject in the same place every time, so there's one crop per game and kind (`ART` in
`parse.ts`). Tried on 41 banners from August to November 2026, about half of them not looked at beforehand:
all usable. **If one looks bad:** delete the file, add an entry with another picture or `part` to
`scripts/art/banner-art.json`, and run `python scripts/art/banner-art.py`. If a game changes its layout, change its crop.
Art of finished banners is kept (about 25 kB each).

**HI3** has one picture per battlesuit, weapon and AstralOp instead (`vita.webp`), because the same ones keep coming
back. `scripts/hi3/update.ts` fetches the ones that are missing and lists what it couldn't find. Weapon cards have
the weapon on the right and its stigmata next to it, fading out behind the text (`equipment` in `banner-art.py`; the
shade is `.weapon-art` in `index.css`). HoYo's debut posts have it the other way around, so the script swaps the two.
A Divine Key (a weapon that came after its battlesuit) gets the wiki's small icon and the wiki's stigmata; for a sharper
weapon, delete the file and add its HoYoLAB picture to `banner-art.json` with a `box` and `stigmata`.
A picture made for one banner still wins over its item's.

## What it never does

- **Change the first day or the top rate-ups of a banner that started.** Saved pulls are matched to a banner by
  those. A difference is reported. One day off is only a time zone, so the app's day stays, unreported.
- Touch banners that ended over 30 days ago, or empty something because the source left it out.
- Replace art that's already there: pictures picked by hand stay.

## Dates

America's day. Endfield's tables use the Asian server's clock: most banners change at the same clock time
everywhere, and "synced" ones at the same moment, which is the day before in America.

Endfield's weapon issues end "after 3 Chartered Headhunting banners", in the game's own words. So the end is
the third banner's, and unknown until that one is on the wiki. Until then the picker shows the banner cycles left, the running one included (`cyclesLeft` in `src/calc/session.ts`). The wiki's own end dates for these are guesses:
in December 2026 they had two issues wrong that the rule had right. Rerun issues have a real end date.

## When something needs a person

- **Doesn't fit:** one GitHub issue, "Banners need a look". It closes itself when solved; closing it by hand means "seen".
- **A game can't be read:** its list stays as it was and the job fails, so GitHub sends an email.
