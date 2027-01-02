# Fan content rules: what publishers allow and ask for

What each publisher says about fan sites using its game's name, art, logo and fonts. Read before adding a game, a page that doesn't sit in `Layout`, or a logo, font or art from a game. This is a summary of their pages, not legal advice; when they differ, the page counts.

## Rules for this app

1. **Every page that shows a game has its publisher's notice.** `LegalNotice.tsx` draws it from `notice` in the game's settings. `Layout` adds it to every page inside it (one game's on that game's pages, all of them elsewhere). A page outside `Layout`, like `SharedPage.tsx`, has to add it itself.
2. **A new game or publisher needs this research first**, before any of its art, logo or name goes in:
   - Find the publisher's own fan content rules for the **global** version, and its terms of service. Fan sites' summaries are often wrong or out of date: read the original.
   - Look for: non-commercial use, fan sites, the notice it wants and its exact wording, official art used as it is, logos, fonts, names in a domain, unreleased content.
   - Look for what it has taken action against, and what popular fan sites do.
   - Add a section below with the links and the date, then put the notice in the game's settings. `notice` is required, so the build fails without one, and `notices.test.ts` checks that its link is in this file.
3. **Keep the publisher's wording.** Don't shorten or rephrase it.
4. **Stay free and non-commercial**: no ads, paid features or sales. Everything below depends on it. If that is ever considered, redo this research first.
5. **Never look official.** The app has its own name and icon. A game's logo may only label that game, unaltered, never stand for the app. No game names in a domain.
6. **No font files taken from games.** They can belong to a third company, which a publisher's rules don't cover. Use a free font that looks similar, and check its license.
7. **Only what the publisher has officially released or announced.** No leaks, and nothing found only in the game's files before it's announced.
8. Check the pages again when a game's rules are needed for something new. They change without notice.

## HoYoverse (checked 2027-01-01)

Genshin [Legal FAQ](https://www.hoyolab.com/article/143107) · HSR [Fan Creations Guide](https://www.hoyolab.com/article/17883171) · ZZZ [Fan Creations Guide](https://www.hoyolab.com/article/30075725) · HI3 [material usage and fanwork](https://www.hoyolab.com/article/1463874) · Genshin [merchandise](https://www.hoyolab.com/article/1372702)

- **Fan sites:** asked about directly. Non-commercial personal use of pictures, text and audio isn't prohibited, on a personal fan site too. Plain reposting is left out. It isn't a license: they keep all rights and can object later.
- **Notice:** required, wording given. Genshin's is shorter and names COGNOSPHERE, the others name miHoYo.
- **Logos and fonts:** not mentioned anywhere. Logos plausibly fall under "pictures". Genshin's is used as the title of its Loadouts tab since 2027-01-02, unaltered.
- **Names in a domain or trademark:** advised against.
- **Unreleased material:** not covered, even with the notice.
- **Direct use of official material** is banned for merchandise and its product pages.
- HSR's guide has a v2.0, seen only as [a copy on another site](https://www.animonlifeofficial.com/honkai-star-rail-info/qp6rp4exa49k68wsosabdzld872j89), with the same answer about fan sites. The terms of service couldn't be read.
- **Action taken:** against leaks, datamining and private servers ([HomDGCat](https://www.pcgamer.com/games/rpg/genshin-impact-fan-wiki-operator-may-be-having-second-thoughts-about-datamining-after-cognosphere-unleashes-the-lawyers-says-it-will-only-update-live-game-data-in-the-future), [Honey Hunter](https://www.nme.com/news/gaming-news/genshin-impact-fan-wiki-taken-down-after-alleged-mihoyo-legal-notice-3043105), which had a notice). None found about a logo.
- **Fonts:** Genshin's is reportedly by Hanyi; the ZZZ font on Enka.Network names Shanghai Mengyan (inpin) as its owner.

## Arknights: Yostar, for Hypergryph (checked 2027-01-01)

Global [re-creation terms](https://www.arknights.global/fankit/guidelines) and [fan kit terms](https://www.arknights.global/fankit/precautions), not linked prominently · [terms of service](https://www.arknights.global/terms_of_service) · Japan's [guidelines](https://www.arknights.jp/fankit/guidelines). The pages are built by script, so they need a browser.

- **Fan works:** allowed without asking, for individuals and non-profit groups, if non-commercial. Fan sites aren't mentioned.
- **Notice:** has to say that the work is derived from Arknights and that commercial use is prohibited. No wording given; ours is our own.
- **Official art:** works with little or nothing original are prohibited, with direct copying of in-game illustrations, video and audio as the example.
- **Fan kit** (wallpapers and stickers): only for private social media accounts, non-commercially. Not for websites.
- **Logos:** the terms of service list logos, artwork and names as theirs and allow nothing beyond what they say. Fonts aren't mentioned.

## Arknights: Endfield: GRYPHLINE, for Hypergryph (checked 2027-01-01)

Global [fan content and streaming guidelines](https://endfield.gryphline.com/en-us/news/4497) of 2026-02-03 (the Japanese page says revised 2026-08-24). The Japanese version only covers Japan; the English one has no such limit. The terms of service weren't found.

- **Fan works:** allowed without asking, for individuals and unincorporated groups, if non-profit. At most the costs may be charged. Fan sites aren't mentioned.
- **Notice:** none asked for. Ours says where it comes from anyway.
- **Official art:** copying official material directly without clear originality is prohibited.
- **Looking official:** prohibited. Logos and fonts aren't mentioned.
- **Figures and 3D prints**, and their files: prohibited.
- **Action taken** by Hypergryph: [against leakers](https://automaton-media.com/en/news/arknights-leakers-ordered-to-pay-190k-usd-in-damages-in-one-of-several-crackdowns-by-developer-endfield-leakers-also-penalized/) and [private servers](https://github.com/github/dmca/blob/master/2025/03/2025-03-06-arknights-endfield.md). None found against a wiki, tool or logo.

## What popular fan sites do (looked at 2027-01-01, mostly home pages)

- **Official logo:** Fandom's Genshin, HSR and ZZZ wikis, Game8's page banners (HSR, Endfield).
- **Altered or imitated:** Fandom's HI3 wiki, GenshinBuilds, both wiki.gg Arknights wikis.
- **Own logo, games named in text or by a character's picture:** Enka.Network, Prydwen, Paimon.moe, StarDB, rng.moe, Aceship.
- **Fonts:** Enka.Network has what look like Genshin's and ZZZ's. rng.moe uses a similar one, LT Panneaux. Most use an ordinary font.
