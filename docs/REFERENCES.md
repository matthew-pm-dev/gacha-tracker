# Game information references

A running log of sources that worked for game facts (banners, rates, prices, versions), so later
work can reuse them instead of searching again. **Add to it whenever a search turns up something
useful**, with the date and what it was used for. Facts the user confirmed in game are in
[GAME-RULES.md](GAME-RULES.md) or noted as confirmed below, and beat any source here.

Downloads made from these sources sit in the git-ignored `tmp/wiki/` (raw API answers) and
`private/import/` (the scripts that turn them into data); see `private/import/README.md`.

## How to read the wikis

- **Fandom wiki pages refuse automated fetches (402/403), but their MediaWiki API works**:
  - `https://<wiki>.fandom.com/api.php?action=parse&page=<Page>&prop=text&format=json` (rendered page)
  - `https://<wiki>.fandom.com/api.php?action=query&prop=revisions&rvprop=content&rvslots=main&format=json&titles=A|B|C` (wikitext, up to ~45 titles per request; add `&rvsection=0` for just the infobox/lead, `&redirects=1` to follow redirects)
  - `...&list=search&srsearch=<words>&srlimit=20` to find page titles.
  - Wikis: `genshin-impact`, `honkai-star-rail`, `zenless-zone-zero`, `honkaiimpact3`.
- **Endfield**: endfield.wiki.gg (same MediaWiki API at `/api.php`; refused automated requests on 2026-12-20).
- Send a generic User-Agent (e.g. `gacha-tracker-import/1.0`); never personal details.

## Banner history (used by the pull tracker's built-in lists and the sheet imports)

| Game | Source | Notes |
| --- | --- | --- |
| Genshin | fandom `Wish/List` | Banner titles and dates; each banner page's item pool has `weapon_5_F` / `character_5_F` and the `_4_F` rate-ups. Don't read the summary text: it words some banners differently. |
| HSR | fandom `Character Event Warp`, `Light Cone Event Warp` | Titles; each banner page's infobox has `character_5_F` / `lightcone_5_F` and the `_4_F` rate-ups. |
| ZZZ | fandom `Exclusive Channel/History`, `W-Engine Channel/History` | Each banner page's item pool has `agent_A` / `w-engine_A` (random A-ranks) and the `_F` rate-ups. The history pages have full tables, but `Exclusive Rescreening/2026-01-21` is missing. `Exclusive Rescreening` and `W-Engine Reverberation` feature three S-ranks and no A-ranks. |
| Endfield | endfield.wiki.gg `Headhunting/Banners/2026`, `Arsenal_Exchange/Issues/2026` | Weapon rarities from the wiki's weapon list colors (`#FF7000` 6★, `#FFBA03` 5★, `#9451F8` 4★, `#5AC4FA` 3★). The 5★ operator list is hand-written in `gamedata.py` and may be incomplete. |
| HI3 | fandom `Version_<n>` pages (5.8 to 9.1) | No banner schedule exists on the wiki. Each version page has the NA release date (`debut_NA`) and the battlesuits/AstralOps that debuted; the sheet import dates banners from these. |
| HI3 | https://marisaimpact.com/calendar92 (`calendar` + version without the dot; the page lists 7.7 on) | Checked 2026-12-24. The whole patch by week, reruns and mid-patch supplies included, as text. Posted about a month early from the CN server, with estimated global dates, so regional servers can differ. The 9.1 page's calendar matches the official global schedule image for the first six weeks. Best source for the full list. Refuses GitHub's servers (403); works from a PC. |
| HI3 | HoYoLAB, official account (uid 147839994): `https://bbs-api-os.hoyolab.com/community/post/wapi/userPost?uid=147839994&size=50`, then `.../getPostFull?post_id=<id>` | Checked 2026-12-24. Official global. The "debuts" / "coming soon" posts, 1 to 2 weeks before a patch, usually give the new supplies' end date in text ("until 12:00, FEB 5"). Reruns aren't in text; big patches have a "Supply Events Preview" image. |
| HI3 | `https://sg-public-api-static.hoyoverse.com/content_v2_user/app/5fcd2aa439ca4aea/getContentList?iPage=1&iPageSize=50&sLangKey=en-us&iChanId=514` | Checked 2026-12-24. Data behind the official global news site: patch notes on launch day. Names the new supplies, no end dates. |
| HI3 | https://hoyobuild.com/en/hi3/banners | Checked 2026-12-24. Battlesuit supplies since 7.3 with dates; no equipment or AstralOps, and 9.2 wasn't in yet on launch day. Refuses automated requests, so for reading by hand only. Not usable: honkaihelpers.com (its 9.2 page still showed 8.7 supplies). |
| HI3 | fandom weapon and stigmata pages (linked from `Version_<n>`) | Checked 2026-12-24. Each has its version, piece names, and the battlesuit it's for ("[[X]] equip bonus"). Pages for new gear can come days after the patch. |
| HI3 | fandom battlesuit pages (`rvsection=0`) | The `character` field maps a battlesuit to its character (e.g. Sugary Starburst = Shigure Kira, Terminal Aide 0017 = Prometheus, Fenghuang of Vicissitude = Fu Hua, "Garuda"). |

## Gacha rules and rates

- **Whose signature weapon it is**: HSR Light Cone pages have a `characters` field (the owner comes first); ZZZ W-Engine pages say "[[X]]'s [[Exclusive W-Engine]]"; Genshin weapon pages don't say, but weapon and character infoboxes both give the weapon type.
- **HI3 supplies**: fandom `Battlesuit Supply` and `Supplies` (2026-12). Battlesuit Supply (Expansion Supply before 7.3): featured S-rank within 90 (100 before 7.3), A-rank or better every 10, carries over, no 50/50. Equipment Supply: featured weapon within 60. Its part 1 version (Focused Supply, before 7.3) only has the every-10 rule on the wiki; the app's 50 per on-banner item is unverified. AstralOp Supply: featured within 60. Ranks S / SS / SSS.
- **HI3 part 2 overview**: https://sportskeeda.com/esports/all-honkai-impact-3rd-part-2-gacha-system-overhaul and https://honkaifaq.vercel.app/faq/74
- **Endfield** (2026-12): https://game8.co/games/Arknights-Endfield/archives/576231 (6★ 0.8%, 5★ 8%, 4★ 91.2%; soft pity ~65, hard 80, featured by 120), https://www.prydwen.gg/arknights-endfield/guides/gacha-system, https://mobalytics.gg/arknights-endfield/profile/mattjestic-multigaming/guides/gatcha-rates (5★-or-better every 10; Arsenal rates, unverified). The user confirmed: Arsenal 6★ by 40, featured by 80, 10-pulls only.
- **Genshin weapon banner** (2026-12-20): fandom `Weapon Event Wish` has the rates, the 75/25 and carry-over rules and the Epitomized Path (Fate Points); `Epitome Invocation` has the community data for the even split. Weapon pages don't say whose signature weapon it is. Past rules: `Weapon Event Wish/Change History`, and old page versions through the API (`rvstart=<date>&rvdir=older&rvlimit=1`).
- **HoYo games** (from the official in-game rate details, not re-checked online): 4★/A-rank base rate Genshin 5.1% character / 6.0% weapon, HSR 5.1% / 6.6% Light Cone, ZZZ 9.4% / 15% W-Engine; one guaranteed every 10; featured share 50% (75% on weapon banners). Top rarity: 0.6% on character banners in all three; weapon banners Genshin 0.7%, HSR 0.8%, ZZZ 1.0%.

## Versions and dates

- `src/games/versions.ts` lists each game's versions; dates from the game wikis' version pages (global server). HI3 NA dates: fandom `Version_<n>` pages, as above.

## Prices and money

- Exchange rates: Frankfurter API (`https://api.frankfurter.dev/v1`), used by `src/lib/`.
- Store prices: from the official top-up pages and real purchases; see the comments in `src/games/*.ts`.
