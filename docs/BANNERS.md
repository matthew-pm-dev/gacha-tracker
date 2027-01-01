# Banner and version updates: how they work

Genshin, HSR, ZZZ, Endfield and Arknights update themselves: `scripts/banners/update.ts` runs every 4 hours on GitHub
(`banners.yml`; it starts them hours late, so once a day missed launches), and by hand with `node scripts/banners/update.ts` (add game ids to do only those). It
edits `src/games/pulldata/<game>.json` and `src/games/versions.ts`. If anything changed, the job runs
the checks, saves to `main` and deploys. The rules are in `scripts/banners/parse.ts`, with tests. HI3
has its own daily updater, [below](#hi3). Arknights' rules are in `scripts/banners/arknights.ts`, [below](#arknights).

## Sources

- **Genshin, HSR, ZZZ:** the fandom wiki's page per banner gives dates, rate-ups and what else can drop.
  The in-game notice board checks the end dates of running banners and gives the version that's out.
- **Endfield:** endfield.wiki.gg. Character banners from a page per year (the new year's is picked up by itself), weapon
  issues from its `Issues` table, since the pages stopped listing them around the end of 2026. Fewer than 5 of either means the wiki changed: the job fails.

Addresses and quirks: [REFERENCES.md](REFERENCES.md).

## What it does by itself

- Adds new banners, items and versions. A version is added on its first day, so the Patch field doesn't offer it early.
- Fills in rate-ups that weren't announced yet, and corrects end dates. If the notice board names one other end date, that wins.
- Adds a second-rarity item to `midPool` from the first banner that can give it at random.
- Adds a top-rarity item to `lossOnly` when a limited banner's page lists it and the standard pool doesn't
  have it. It's offered as a quick pick from that day on. ZZZ lets players put some past limiteds in that pool.
- Finds a new weapon's owner: from its wiki page, or the only character that fits.
- Gives banners with their own pity their own type (`own` in `parse.ts`): ZZZ's Rescreening and Reverberation by the page's
  title, HSR's Fate warps by the page's type. Fate's come from two categories of their own, with only a few pages.
- Removes or moves a coming banner that the source dropped or moved: nobody can have pulled on it.

## Banner art

The updater lists the pictures that are missing for running and coming banners in `tmp/banner-art-jobs.json`, and
`python scripts/art/banner-art.py --jobs tmp/banner-art-jobs.json` fetches them from the wikis and saves small copies.
A picture that isn't on the wiki yet is tried again at the next run, with a plain card until then. After 4 days of a
running banner without one, it's reported.

HSR's Light Cone banners only get their picture after the launch (1 to 28 hours after, in late 2026). Until then the
Light Cone's own art is used, as a tilted card in front of a blur of itself (`portrait` in `banner-art.py`), which is how
the game shows them. All 60 so far have it. For the 24 newest it was there before the first banner: usually half a
day or more, but only just for the two of 2026-12-23. HoYoLAB's "Event Warp: Phase" posts are 1 to 2 days early, but show them tiny and laid out differently every patch.

ZZZ's character pictures with the date in their name are often added only after the launch, sometimes weeks later. Until
then the announcement's is used, which has just the banner's name and the character on the right, so no crop.

A game's pictures have the subject in the same place every time, so there's one crop per game and kind (`ART` in
`parse.ts`). Where the subject isn't on the right already, the card ends at the subject's right edge; the picture's own
left side stays, and past its edge it goes on mirrored and blurred (`up_to` in `banner-art.py`). Never leave a part
empty: behind the live logger that looks like the art fades out halfway. Tried on 41 banners from August to November 2026, about half of them not looked at beforehand:
all usable. **If one looks bad:** delete the file, add an entry with another picture or `part` to
`scripts/art/banner-art.json`, and run `python scripts/art/banner-art.py`. If a game changes its layout, change its crop.
Art of finished banners is kept (about 50 kB each).

**HI3** has one picture per battlesuit, weapon and AstralOp instead (`vita.webp`), because the same ones keep coming
back. `scripts/hi3/update.ts` fetches the ones that are missing and lists what it couldn't find. Weapon cards have
the weapon on the right and its stigmata next to it, fading out behind the text (`equipment` in `banner-art.py`; the
shade is `.weapon-art` in `index.css`). HoYo's debut posts have it the other way around, so the script swaps the two.
A Divine Key (a weapon that came after its battlesuit) gets the wiki's small icon and the wiki's stigmata; for a sharper
weapon, delete the file and add its HoYoLAB picture to `banner-art.json` with a `box` and `stigmata`.
A picture made for one banner still wins over its item's.

## Will the art be there at launch?

Status on 2027-01-01, from the wikis' upload times of the banners since July 2026 (light cones: the 24 newest, since July 2025).

| Game | Art of a banner goes up | What the updater does about it | Ready at launch? |
|---|---|---|---|
| Genshin | 2 to 5.5 days before | Nothing special | Yes |
| HSR characters | New ones 10 hours to 3 days before; reruns have their splash art already | Splash art first, the banner's own picture second | Usually. "Indelible Coterie" has no splash art under its name, so it waits for the launch |
| HSR Light Cones | 1 to 28 hours after in most patches since September, later before that | The Light Cone's own art, usually up half a day or more before | Usually; a brand-new one can be late (two were up only just in time) |
| ZZZ characters | With the date in its name: from just before launch to weeks after. Without: before launch for 15 of 16 | The one without a date when there's no dated one | Usually |
| ZZZ W-Engines | 1 to 2 days before, mostly; one a day after | Nothing special | Usually |
| Endfield | 2 to 27 hours before; one weapon issue 16 hours after | Only the more frequent runs | Often, but tight |
| Arknights | 12 hours to 6 days before. Standard banners: not known, the check didn't find their files, but January 1's was in time | Nothing special | Yes, as far as known |
| HI3 | Not checked. Its art is per item, from HoYoLAB's debut posts and the wiki, so reruns have it | Its own job, still once a day | Not known |

**The schedule:** GitHub starts scheduled jobs late. The daily one of 12:47 UTC started between 17:51 and 23:00 on
December 26 to 31, 5 to 10 hours late, and HI3's (11:23 UTC) the same. So since 2027-01-01 the banner job is set for every 4 hours.

**Concerns and holes:**
- How late the 4-hourly runs start, and whether some are skipped, isn't known yet. Check after a few days:
  `gh run list --workflow banners.yml --event schedule`. Endfield and new Light Cones depend on it the most.
- HI3's job has the same delay, and still runs once a day. Its new-patch banners also show from midnight, as its source has no hour for those.
- A stand-in is never replaced: once a banner has a picture, a better one that comes later isn't fetched.
- Everything except HI3 depends on volunteers at wikis: uploads can stop, and a file with another name or spelling isn't found.
- The crops assume that the layout stays the same. Nobody looks at a picture before it goes live.
- A missing picture is only reported after 4 days of a running banner, so a plain card at launch goes unnoticed.
- Changes only go live if all checks pass: a failing test also holds back new art.
- Until there's art, the card is plain. It works, but a better placeholder is in [TODO.md](../TODO.md).

## What it never does

- **Change the first day or the top rate-ups of a banner that started.** Saved pulls are matched to a banner by
  those. A difference is reported. One day off is only a time zone, so the app's day stays, unreported.
- Touch banners that ended over 30 days ago, or empty something because the source left it out.
- Replace art that's already there: pictures picked by hand stay.

## Dates

America's day, and the exact moment a banner opens and closes where the source has it (`times` in
`src/games/pulldata/types.ts`, in UTC). The day is what saved pulls are matched by; the moment decides whether the
banner is shown as running (`hasOpened` and `isOver` in `src/calc/session.ts`). Without one, it's the whole day.

- **Genshin, HSR, ZZZ:** the wiki's `time_start` and `time_end`. No offset means the server's clock (UTC-5).
  A patch's first banners are in `GMT+8`, and open the evening before their day in America.
- **Endfield:** the wiki. Estimated ends have no time. An issue that opens with a version can have the wrong hour for
  America in the table, so it gets the character banner's. **Arknights:** the game's data.
- **HI3:** the hours in the article, which are the same on every server's own clock. A patch's first supplies open
  after maintenance, and no source says when that is, so those show from midnight.
- Banners from before 2027 mostly have no times: the updater only fills them in until 30 days after the end.

Endfield's banner pages use the Asian server's clock: most banners change at the same clock time
everywhere, and "synced" ones at the same moment, which is the day before in America.

Endfield's weapon issues end "after 3 Chartered Headhunting banners", in the game's own words. So the end is
the third banner's, and unknown until that one is on the wiki. Until then the picker shows the banner cycles left, the running one included (`cyclesLeft` in `src/calc/session.ts`). The wiki's own end dates for these are guesses:
in December 2026 they had two issues wrong that the rule had right. A rerun's issue
ends together with its operator's banner, on the wiki's date: the version update, or earlier when another rerun follows or
it's simply shorter (Gilberta's, Tangtang's). That's not marked as an estimate (confirmed in game for Rossi's, January 2027).
Reruns never go on past their version; one listed that way is reported.

## When something needs a person

- **Doesn't fit:** one GitHub issue, "Banners need a look". It closes itself when solved; closing it by hand means "seen".
- **A game can't be read:** its list stays as it was and the job fails, so GitHub sends an email.

## Arknights

The list starts in January 2026. Rules in `scripts/banners/arknights.ts`, with tests.

- **The game's own data** gives the dates (the server's clock, UTC-7), the kind of banner, the kernel banners' operators
  and who can be chosen on Orienteering and Kernel Locating. **The wiki's page per year** gives the other operators, titles
  and pictures. Where their dates differ, the game's are used.
- Each two-week rotation of the standard and kernel banner is a banner of its own, so old pulls keep the rate-ups they were made under.
- The game's data has the next standard banner about two weeks ahead, without its operators. It's listed without them
  ("rate-ups not known yet") until the wiki has them; a banner already pulled on then gets them too.
- Limited banners list the new limited operator first. Older limited ones with a higher chance are in `also`, for the quick picks.
- Who is in a limited banner's spark shop (`shops`) comes from the series on the wiki's `Operator/Limited` page. The page has no prices: 300 or 200 is worked out from how many newer banners the series has had (`SERIES`), so a wrong one is fixed there.
- The operator lists and pools (`topPools` for 6★s, `midPools` for 5★s) are rebuilt every time: kernel ones from the game's data, standard ones from the wiki's category.
- It reports a new kind of banner, a guarantee other than the usual 300 or 120, an unknown operator, and when no standard or
  kernel banner is running (there always is one, so the sources have probably stopped).
- Not listed: Starter's and Returning banners, and banners from the Chinese server without a global date.

## HI3

`scripts/hi3/update.ts`, every day on GitHub (`hi3-banners.yml`) or by hand. It rewrites the current patch
and the next one; older patches are left alone, so hand fixes there are kept. Rules in `parse.ts`, with tests.

- **What runs when:** gamersfate.fr's article about the patch (French, out 3 to 4 weeks before it).
- **Checked against** HoYo's Chinese posts on Miyoushe, four weeks ahead of us. HoYo's dates win, and a banner
  the article left out is added. Read only the supply's own "开放时间" line: gift packs in the same post have dates
  too. AstralOps and ascensions usually have dates as text; many battlesuit and equipment reruns only have them
  in a picture, so those come from the article alone. If most dates differ, the four weeks are off for that
  patch: none are used, and it's reported.
- **HoYo's global posts** (HoYoLAB) win over both for the end of a patch's new supplies.
- Miyoushe is asked little and slowly, and each post is opened once (`china.json`): many quick requests set off
  its traffic check. GitHub can't always reach it; then the next day tries again.
- **Names:** `names.json` has what the French articles and Chinese posts call each battlesuit and AstralOp. New
  ones are learned from HoYo's own titles once its debut post is out, one to two weeks before a patch. Until
  then the banner is reported as unknown and left out.
- **Equipment:** a battlesuit's weapon is its debut set, or its newest Divine Key where the article says "Clé
  divine". Names come from the wiki, or HoYo's post until the wiki has them, kept in `gear.json` (hand fixes
  with `"source": "user"`; the wiki replaces them later).
- A running banner keeps its first day, since saved pulls are matched by it, and is never dropped.
- Not listed: the anniversary and New Year supplies with several units taking turns, returnee supplies, outfits.
- Anything not worked out goes in the "HI3 banners need a look" issue. Closing it means "seen".
