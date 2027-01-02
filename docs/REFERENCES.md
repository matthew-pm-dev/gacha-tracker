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
- **Endfield**: endfield.wiki.gg (same MediaWiki API at `/api.php`; refused automated requests on 2026-12-20, worked again on 2026-12-24); arknights.wiki.gg works the same way.
- Send a generic User-Agent (e.g. `gacha-tracker-import/1.0`); never personal details.

## Banner history (used by the pull tracker's built-in lists and the sheet imports)

| Game | Source | Notes |
| --- | --- | --- |
| Genshin | fandom `Wish/List` | Banner titles and dates; each banner page's item pool has `weapon_5_F` / `character_5_F` and the `_4_F` rate-ups. Don't read the summary text: it words some banners differently. |
| HSR | fandom `Character Event Warp`, `Light Cone Event Warp` | Titles; each banner page's infobox has `character_5_F` / `lightcone_5_F` and the `_4_F` rate-ups. |
| ZZZ | fandom `Exclusive Channel/History`, `W-Engine Channel/History` | Each banner page's item pool has `agent_A` / `w-engine_A` (random A-ranks) and the `_F` rate-ups. The history pages have full tables, but `Exclusive Rescreening/2026-01-21` is missing. `Exclusive Rescreening` and `W-Engine Reverberation` feature three S-ranks and no A-ranks. |
| Endfield | endfield.wiki.gg `Headhunting/Banners/2026`, `Arsenal_Exchange/Issues/2026` | Weapon rarities from the wiki's weapon list colors (`#FF7000` 6★, `#FFBA03` 5★, `#9451F8` 4★, `#5AC4FA` 3★). The 5★ operator list is hand-written in `gamedata.py` and may be incomplete. |
| HI3 | fandom `Version_<n>` pages (5.8 to 9.1) | No banner schedule exists on the wiki. Each version page has the NA release date (`debut_NA`) and the battlesuits/AstralOps that debuted; the sheet import dates banners from these. |
| HI3 | https://marisaimpact.com/calendar92 (`calendar` + version without the dot; the page lists 7.7 on) | Checked 2026-12-24. The whole patch by week, reruns and mid-patch supplies included, as text. Posted about a month early from the CN server, with estimated global dates, so regional servers can differ. The 9.1 page's calendar matches the official global schedule image for the first six weeks. Used for the list until 2026-12-26 (updater code for it is in the git history). Refuses GitHub's servers (403); works from a PC. |
| HI3 | https://honkaihelpers.com/calendar/ (also `/calendar/9-2/`) | Checked 2026-12-26 from a PC. One schedule picture per patch since 8.7, made by @NekoNewss on X, address in the page's HTML; `robots.txt` allows it. The page's text is left over from 8.7: only the picture is current. Same grid every time (rows are supplies, columns are weeks with estimated global dates), and it agrees with our list for all six patches. Windows' text recognition read every row title and 9.2's five banners; it garbled pale text and nicknames in others, and some cells have only a face (9.1's AstralOps). Pictures across several rows are jokes, not banners. **Tested on GitHub the same day:** Tesseract read nearly every name, and the rows and weeks can be found from the lines (34 of 39 rows split right), so it can be done. But like Marisa's site, it sits behind Cloudflare's bot check, which refused the updater's requests on 10 of 10 GitHub machines (403, `cf-mitigated: challenge`). curl got through on both sites; that would be getting around the check, so don't, unless the owner agrees. HoYoLAB and the wiki answer GitHub normally. |
| HI3 | Miyoushe (HoYo's Chinese HoYoLAB), official account uid 73565430: `https://bbs-api.miyoushe.com/post/wapi/searchPosts?gids=1&keyword=装备补给&size=50` (also 角色补给, 协同补给, 跃升补给, 跃升武装), posts titled `【补给】…` | Checked 2026-12-26 from a PC. **Official, one post per banner, reruns included**, 1-3 days before it starts in China, where patches run 4 weeks (28 days) before ours (8.7 to 9.2). Titles name the battlesuit, or weapon & stigmata, in Chinese. Against our list since 8.7: 49 of 64 banners found. AstralOp rotations are one post with everyone's days as text. Not found: mostly a patch's first-day reruns. **Many battlesuit and equipment reruns have their dates only in a picture; dates further down such a post belong to gift packs.** Opening many posts quickly (`getPostFull`, about 65) triggers its traffic check (code 1034): ask little, and don't work around it. From GitHub: 4 of 6 machines got through, 2 timed out, so retry another day rather than fail. In use, as the check on the row below. |
| HI3 | https://gamersfate.fr (French news site), one article per patch: `https://gamersfate.fr/wp-json/wp/v2/posts?slug=honkai-impact-3rd-event-version-9-2&_fields=date,modified,slug,content` | Checked 2026-12-26. **Every patch from 8.3 to 9.2 has one**, out 3-4 weeks before the patch, with all battlesuit, equipment, ascension and AstralOp supplies as text and European dates (HoYo's Chinese dates moved to ours; subtract a day from 04:00 ends). GitHub reads it fine (6 of 6). Names are French, but every line names the character and battlesuit, and HoYo's own HoYoLAB debut posts have a French title (`x-rpc-language: fr-fr`). Against our list since 8.7: 49 of 64 banners identical, all of 9.2 included. It has mistakes: wrong dates for Sparkle (8.8) and Sushang, Youyun and Theresa (8.9), and Rita's 8.7 rerun is missing (all per Miyoushe). In use, for the full list. |
| all | https://starrailassistant.top/en/reference/public-api/ (free, MIT, `bh3` = HI3) | Checked 2026-12-26. Events and versions, **no banners**; put together after each announcement, HI3 in English was still on 9.1 two days into 9.2. Our own events come from the same official sources, sooner. Its Chinese HI3 file (`bh3.json`) has start days our notes lack: add 28 days. |
| HI3 | HoYoLAB, official account (uid 147839994): `https://bbs-api-os.hoyolab.com/community/post/wapi/userPost?uid=147839994&size=50`, then `.../getPostFull?post_id=<id>` | Checked 2026-12-24. Official global. The "debuts" / "coming soon" posts, 1 to 2 weeks before a patch, usually give the new supplies' end date in text ("until 12:00, FEB 5"). Reruns aren't in text; big patches have a "Supply Events Preview" image. |
| HI3 | `https://sg-public-api-static.hoyoverse.com/content_v2_user/app/5fcd2aa439ca4aea/getContentList?iPage=1&iPageSize=50&sLangKey=en-us&iChanId=514` | Checked 2026-12-24. Data behind the official global news site: patch notes on launch day. Names the new supplies, no end dates. |
| HI3 | https://hoyobuild.com/en/hi3/banners | Checked 2026-12-24. Battlesuit supplies since 7.3 with dates; no equipment or AstralOps, and 9.2 wasn't in yet on launch day. Refuses automated requests, so for reading by hand only. Not usable: honkaihelpers.com (its 9.2 page still showed 8.7 supplies). |
| HI3 | fandom weapon and stigmata pages (linked from `Version_<n>`) | Checked 2026-12-24. Each has its version, piece names, and the battlesuit it's for ("[[X]] equip bonus"). Pages for new gear can come days after the patch. |
| HI3 | fandom battlesuit pages (`rvsection=0`) | The `character` field maps a battlesuit to its character (e.g. Sugary Starburst = Shigure Kira, Terminal Aide 0017 = Prometheus, Fenghuang of Vicissitude = Fu Hua, "Garuda"). |

## Keeping versions and banners up to date (researched 2026-12-24)

What an updater could read for each game. "Tested" means a plain request from a PC with a generic
User-Agent returned the data on 2026-12-24. **From GitHub's servers**, which some sites
refuse, the Genshin, HSR and ZZZ wikis and notice boards and Endfield's news feed and wiki all worked on 2026-12-25; the rest is untried. Decisions and things to check are in [TODO.md](../TODO.md).

| Game | Best source for dates | Second source / names | Verdict |
| --- | --- | --- | --- |
| Genshin | In-game notices (official) | fandom wiki | Good |
| HSR | In-game notices (official) | fandom wiki | Good |
| ZZZ | In-game notices (official) | fandom wiki | Good |
| HI3 | gamersfate.fr (French news site) | Miyoushe and HoYoLAB posts | In use since 2026-12-26; no official full list with all dates as text |
| Endfield | Official news site | endfield.wiki.gg | Good, but some end dates aren't given as dates |
| Arknights | Game data on GitHub (fan-run extract) | arknights.wiki.gg | Good for dates; the wiki is needed for names |

**Genshin, HSR, ZZZ: the in-game notice board.** Tested. Official, no login. JSON, two calls each:
`getAnnList` (titles, start, end) and `getAnnContent` (full text), same parameters:
- Genshin: `https://sg-hk4e-api.hoyoverse.com/common/hk4e_global/announcement/api/getAnnList?game=hk4e&game_biz=hk4e_global&bundle_id=hk4e_global&region=os_usa&lang=en&platform=pc&level=60&uid=100000000&channel_id=1`
- HSR: `https://sg-hkrpg-api.hoyoverse.com/common/hkrpg_global/...`, `game=hkrpg`, `hkrpg_global`, `region=prod_official_usa`
- ZZZ: `https://sg-announcement-static.hoyoverse.com/common/nap_global/...`, `game=nap`, `nap_global`, `region=prod_gf_us`
- The `uid` is a made-up placeholder; never use a real one.
- The list has `list` and `pic_list`; HSR's and ZZZ's banner notices are in `pic_list`.
- **A notice's `start_time` is when the notice went up, not when the banner starts** (Genshin's 7.3 wishes: Dec 14, two days before the patch). The real start is in the text, usually as "After the Version 7.3 update", so it needs the patch date. The `end_time` matched the banner's end on Genshin and ZZZ, but HSR puts several banners with different ends in one notice (4.8: Jan 13 and Feb 1): read the text there.
- The "Update Details" notice ends when the version does, which gives the **next patch's expected date** about 6 weeks ahead: Genshin Jan 27, HSR Feb 1 (its text says so too), ZZZ Jan 13. It doesn't give the next version's number.
- Only shows what's running or about to. The next phase's banners appear a day or so before they start.
- Also lists events with end dates, which the planned events view needs.

**Same games, other sources**
- HoYoLAB official posts: `https://bbs-api-os.hoyolab.com/community/post/wapi/getNewsList?gids=<2 Genshin, 6 HSR, 8 ZZZ>&page_size=30&type=1`, then `getPostFull?post_id=<id>`. Tested. Same text as the notices, and older posts stay up, so good for catching up on missed patches. `content` is sometimes just "en-us": the text is then in `structured_content`. Filter on the official accounts (1015537, 172534910, 219270333): others post there too.
- Fandom wikis (see the top of this page). Tested. Give names, 4★s and titles in the form the app uses, and had the next phase's banners for HSR and ZZZ weeks early. `Version/<n>` pages have the release date, but the next version's page was missing (HSR, ZZZ) or had no date (Genshin 7.4).
- `https://api.ennead.cc/mihoyo/<genshin|starrail|zenless>/calendar`: unofficial, one person's service. Tested. Neat: banners with real start and end times, 4★s and the next phase. **Its ZZZ W-Engine names were wrong** (e.g. "Scorching Breath" where HoYo says "Dragonfire Mirage") and one coming agent had no name. Its times look like one server's (not America's), so use it only to cross-check.
- https://www.prydwen.gg (`/star-rail/banners`, `/zenless/banners`, `/arknights-endfield/banners`): pages load and are current. For checking by eye.

**HoYo wikis, one page per banner (tested 2026-12-26: the best source for the lists).** A category lists the pages, newest first, and one request returns 50 of them with their text:
`action=query&prop=revisions&rvprop=content&rvslots=main&generator=categorymembers&gcmnamespace=0&gcmsort=timestamp&gcmdir=desc&gcmlimit=50&gcmtitle=Category:<name>`
- Categories: Genshin `Character Event Wishes`, `Weapon Event Wishes`; HSR `Character Event Warps`, `Light Cone Event Warps`; ZZZ `Exclusive Channel Signal Searches`, `W-Engine Channel Signal Searches`.
- Each page has `time_start`, `time_end`, the rate-ups (`character_5_F`, `weapon_4_F`, `lightcone_5_F`, `agent_S_F`, ...), what else can drop (the same without `_F`) and its picture's file name (`image`). The updater uses these: [BANNERS.md](BANNERS.md). Skip pages without `time_start` (a banner's overview page, or one not dated yet). HTML comments have to be removed first.
- Compared with the app's lists for banners from May 2026 on: all 125 the app had were identical. The wiki also had six HSR Light Cone reruns from 2026 that the app lacked.
- Coming banners are there early (HSR and ZZZ: the whole next phase, sometimes without 4★s until announced; those need filling in later).
- `Version/<n>` pages: `date` (Genshin, ZZZ) or `release_date` (HSR); the next version's page can have `expected` or a date.

**HI3.** Sources and updater as in the table above. Its in-game notice board couldn't be read (the address pattern of the other games gives errors; more variants tried 2026-12-26). The patch notes' first line gives the patch's dates: 9.2 ends, so 9.3 starts, on 2027-02-25. The wiki's `Version 9.2` page has the CN date (Nov 26), four weeks before global (Dec 24), which hints at the next patch early.

**HI3 events** (searched 2026-12-26; how they're used: "HI3" in [EVENTS.md](EVENTS.md)):
- Best: a fandom page per event. `list=categorymembers&cmtitle=Category:Events&cmsort=timestamp&cmdir=desc` gives the newest pages; the `{{Event Entry}}` box has `start`, `end`, `version`, and the text a `==Time==` line, with a second time under the event's shop (usually a week longer). Kinds are categories (`Login Bonus Events`, `Featured Events`, `Debut Events`...); many events have none. The `Events` page itself is outdated. Pages for mid-patch events appear 10 to 20 hours before the start, launch day ones within a day of it. Of the 38 events named in the notes of 8.6 to 9.1, 36 had a page. **One editor made all of them**, so it can stop. Works from GitHub (2026-12-26).
- Official patch notes (news site data, above): the main events by name and kind on launch day, a few dates in text. HoYoLAB's "Update Content Preview: v<n> Events" post has more start dates in text, 10 days early, but only for some patches (9.1, not 9.2).
- Marisa's calendar: later events by week, but often without their names, and it refuses GitHub.
- Not usable: `api.ennead.cc` (no HI3), `nairieberry/HonkaiImpactData` (game data, stopped in 2021), the official X account's "Weekly Event Update" (only names a few events; reading X from a script wasn't tried).

**Endfield**
- Official news: `https://endfield.gryphline.com/en-us/news` (list, embedded as JSON), `/en-us/news/<cid>` (text). Tested. One notice per banner and weapon issue, posted a day before, and "Version Update Notes" with maintenance times for both server groups.
- Ends can be words: "Before version update and maintenance" (Rossi's rerun), or "ends after 3 Chartered Headhunting banners" (weapon issues). The first means the next patch day (the version's end on the wiki), which is when a rerun's operator and weapon both end (confirmed in game, 2027-01-01). The second can't become a date until the later banners are known.
- endfield.wiki.gg `Headhunting/Banners/2026` (`action=parse&prop=wikitext`), `action=cargoquery&tables=Issues` for weapon issues (the `Arsenal_Exchange/Issues/2026` page only shows that table since about 2026-12-31; fields: `Name,Type,Image,RerunIndex,WeaponsFeatured,Weapons6Star,AsiaStartTime,AsiaEndTime,AmeuStartTime,AmeuEndTime`), and `action=cargoquery&tables=Versions&fields=Version,StartTime,EndTime`. Tested (it refused requests on 2026-12-20, so it may again). Dates for both server groups. Its editors mark some weapon ends "not final", and some are wrong (see "Dates" in [BANNERS.md](BANNERS.md)). The `Versions` table also has `VersionNumber`. Cargo times are UTC. The `2027` banner page didn't exist yet on 2027-01-01. There's a `Banners` table too, for when that page goes the same way, but it doesn't say which banners are Chartered or reruns. It refuses browser-like User-Agents; a plain one works.
- The current version ends Jan 7 (Asia) / Jan 6 (America, Europe) according to the wiki. No 1.8 date or banners found from any official source.
- Reruns (`RE-Factor Headhunting` on the wiki, 2026-12-24): pity is shared only between reruns of the same operator, never with Chartered banners; 120 for the featured one; losses are standard 6★s only (checked again 2026-12-28: the wiki's rule, and the pools of all four reruns so far). The rerun weapon issue has the same dates as the operator, unlike first runs (3 Chartered banners).
- Chartered banners: a loss is a standard 6★ or the featured operator of the last two Chartered banners (reruns don't count), all equally likely. The app's pools match the wiki's (`6star` on each banner's page) for every banner, and the official notice for Kay's, which lists the 6★s (2026-12-28). The two launch banners could also give limiteds that hadn't had a banner yet (Gilberta, Yvonne): `also` in `endfield.json`.
- **Official news as JSON** (tested 2026-12-25): `https://web-news.gryphline.com/api/bulletin?lang=en-us&code=arknights_endfield_official&page=1&pageSize=20` (20 at most per page, 148 notices back to 2023; `tab` is `notices`, `news` or `events`), and `/api/bulletin/<cid>` with the same `lang` and `code` for the text. Easier than reading the news pages.
- Patch notes by version (`cid`): 1.1 8907, 1.2 0751, 1.3 0758, 1.4 5200, 1.5 5208, 1.6 9560, 1.7 0740. The wiki's `Versions` table has them as `NewsNumber`. None found for 1.0.
- GitHub's servers can read the news feed and the wiki's tables (tested 2026-12-25).
- Events: the wiki's Cargo table `Events` (`Event,Type,AmeuStartTime,AmeuEndTime,AsiaStartTime,AsiaEndTime`, UTC). How it compares with the patch notes: "Endfield" in [EVENTS.md](EVENTS.md).
- No public game data or in-game notice-board address was found.

**Arknights**
- `https://raw.githubusercontent.com/ArknightsAssets/ArknightsGamedata/master/en/gamedata/excel/gacha_table.json`: `gachaPoolClient` has each banner's `openTime` / `endTime` (Unix time). Tested, updated the same day. Extracted from the global game's own files, so it includes banners up to about two weeks ahead (to Jan 15). `activity_table.json` next to it has the events. The older, better known `Kengxxiao/ArknightsGameData_YoStar` **stopped in November 2025**: don't use it.
- **Recruitment** is in the same file: `recruitDetail` (the in-game list of who can be recruited), `recruitRarityTable` (stars per timer) and `specialTagRarityTable`; tags per operator are in `character_table.json`. To compare: arknights.wiki.gg `Recruitment/Tag combinations/4-star`, `/5-star`, `/Top Operator` (last updated July 2025).
- That file doesn't name the featured operators on standard banners (`DOUBLE_...`), only on kernel ones, and those who can be chosen on Orienteering and Kernel Locating (`rarityPickCharDict`). It also has guarantees: `limitParam.freeCount` (300), `linkageParam` (120). Every operator name on the wiki's 2026 page was found in `character_table.json` (2026-12-27); `classicPotentialItemId` there marks the kernel pool. The spark shop's rules are on the wiki's `Store/Certificate`, `Headhunting Data Contract` and `Headhunting/Banners` pages, the limited series on `Operator/Limited`; in the game's data every `LIMITED` pool, and no other kind, has a shop currency (`LMTGSID`), and `limitParam` names the operator given at 300. The standard pool is the wiki's `Category:Standard Headhunting Operators`. Names come from arknights.wiki.gg: `Headhunting/Banners` (`action=parse&prop=text`, current and coming banners with global dates) and `Headhunting/Banners/2026`. Tested. The dates matched the game data for the four banners compared.
- `Headhunting/Banners/Upcoming` lists CN banners not yet dated for global, roughly 5 months ahead: useful for order, not dates.
- The official site (arknights.global/news) is built by script, and no readable feed was found.
- No version numbers players would know: events take that role.
- Kernel banners list their featured operators as ids (`dynMeta`: two 6★, three 5★); `character_table.json` in the same folder turns ids into names and rarities. Standard ones need the wiki. Both rotate every two weeks.
- **https://www.arkpedia.net/gacha-simulator: for understanding how Arknights banners work**, when something is hard to find elsewhere. Open it in the browser and click around. Banner history by type, global dates (real, datamined, or estimated from CN months ahead), rates, rate-ups, which banners overlap; "How does this work?" explains each type's rules. Fan site. **Not for the updater**: its robots.txt asks automated readers to stay off its data feed and AI crawlers to stay off the site, and the sources above cover the same.

**Headhunting history (Arknights global, researched 2026-12-28)**. Official, but the API isn't documented: this is from open-source tools that use it. Checked ourselves: the addresses exist, and what they answer without a sign-in.
- For players: https://account.yo-star.com, Game Info > Headhunting History. Since 2026-01-14. **Only the last 90 days**, and nothing before the banners of 2025-12-11 ([announcement](https://x.com/ArknightsEN/status/2011343109783945325), [wiki](https://arknights.wiki.gg/wiki/Headhunting)).
- `GET https://account.yo-star.com/api/game/gachas?key=ark&index=1&size=50`: `index` is the page, from 1. Without a sign-in: 401 `noLogin`. An optional `type` filters by one of the names from `/api/game/gacha-types?key=ark` (works without a sign-in: Regular, Limited and Special Headhunting). `size=9999` gives everything at once.
- Answer: `data.count` and `data.rows`, newest first. A row has `at` (milliseconds), `atStr` (UTC-7), `poolId`, `poolName`, `charId`, `charName`, `star`. `poolId` is the id in `gacha_table.json` and `charId` the one in `character_table.json` (above). Opened as a plain page, without the `lang` header, `charName`, `poolName` and `typeName` are empty and `star` is Chinese ("6星"), so go by the ids. The tools prefer the game data's rarity over `star`.
- All pulls of a 10-pull have the same time and are newest first too, so reversing the whole list gives the pull order. The free daily pulls on a limited banner are listed like any other, as single pulls.
- Sign-in is a session cookie pair (`YSSID`, `YSSID.sig`), set after signing in with an emailed code. They give access to the account page: never ask users to paste them, never store them.
- No CORS headers, and `cross-origin-resource-policy: same-origin` (checked): a website can't read it from the browser.
- Code to compare with: [arkpedia](https://github.com/arkpedia/arkpedia/tree/HEAD/lib/account-import) (`yostar.ts`, `records.ts`), [akgcc](https://github.com/akgcc/akgcc-extra-data/blob/HEAD/cfworker.js), [Arknights-Global-Gacha-Analyze](https://github.com/arknights-gacha/Arknights-Global-Gacha-Analyze/blob/HEAD/functions/utils.js). Japan and Korea have the same on account.yostar.co.jp and account.yostar.kr.

**Events (Arknights, researched 2026-12-26)**. GitHub's servers can read all of it (tested 2026-12-26).
- **Game data** (same folder as `gacha_table.json` above). `activity_table.json` (18 MB), `basicInfo`: name, `type` (the kind), `startTime`, `endTime`, and `rewardEndTime`, which is when the event's shop closes. Both ends matched the official notices for the two events compared.
- **New events reach the game data late**: of the 22 added from July to December 2026, most appeared on the day they started and none more than 9 days before. So upcoming events need the wiki.
- `activity_table.json` leaves out Contingency Contract: that's in `crisis_v2_table.json` (`seasonInfoDataMap`, no shop end). Others: `climb_tower_table.json` (`seasonInfos`, Stationary Security Service, 4 months each), `roguelike_topic_table.json` (Integrated Strategies: `details.<theme>.updates` has the monthly periods), `campaign_table.json` (`campaignRotateStageOpenTimes`, the rotating Annihilation map), `stage_table.json` (`forceOpenTable`, 25 MB: when all supply stages are open; the last five matched Contingency Contract or Vector Breakthrough).
- **Wiki**: arknights.wiki.gg `Event` page (`action=parse&prop=wikitext`), `{{Onup events cell}}`: running and upcoming events with global start and end times, about 6 weeks ahead on 2026-12-26. Also has birthday and web events the game data lacks. The Cargo table `EventServerDetails` has kinds and history, but nearly every start is 17:00 UTC, which is wrong for many: use its days only. `Event/Upcoming` lists events from CN without global dates.
- **Official in-game notices**: `https://ark-us-static-online.yo-star.com/announce/Android/announcement.meta.json` (list), then each `webUrl` (HTML, "DURATION: ... (UTC-7)", shop and stages separately). No login. Up to a few days ahead; some notices are only pictures. The address comes from `https://ak-conf.arknights.global/config/prod/official/network_config`.
- Server clock: UTC-7, daily reset 04:00; weekly missions reset Monday 04:00.

**Events (Genshin, researched 2026-12-25)**
- Best for the whole patch, upcoming events included: the official "Version <n> Event Calendar" post on HoYoLAB, about 12 days before the patch (7.3: post 47665080). It's a picture, so it has to be looked at. "Events Preview - Phase I" (47788213), just before the patch, adds the limited-time quest rewards. Find them in `https://bbs-api-os.hoyolab.com/community/post/wapi/userPost?uid=1015537&size=50`.
- As text: fandom `Event` page (`action=parse&prop=text`) lists current and upcoming events with dates; upcoming ones matched the official calendar, but two running ones had a wrong end (Stygian Onslaught and the Archon Quest: Jan 16 instead of Jan 26). Each event's page has `time_start` / `time_end`, a `group` (its kind) and Primogems. **Chosen for the automatic updater**; sorting rules in [EVENTS.md](EVENTS.md).
- The notice board has exact times, but only for events that have started or are about to. The event's real start is in the text there too. Its patch-end times switch between Asia's, Europe's and America's time from one request to the next (seen 2026-12-25).
- `api.ennead.cc` names upcoming events without dates (Genshin). For ZZZ it passes on HoYoLAB's event calendar: Polychrome amounts of the main events and the running end game rounds. Used for those, as an extra only; works from GitHub's servers. HSR's has the same, plus event dates. News sites disagreed with the official calendar on several dates: don't use them.

**No suitable source found for**
- The next version's number and confirmed date, more than about 2 weeks ahead, for any game (only the end of the current version, above).
- An official full HI3 supply list with dates as text.
- A real end date for Endfield weapon issues and "until the update" banners when they start.

## Banner art (researched 2026-12-24)

New banners of Genshin, HSR, ZZZ and Endfield get theirs by themselves from the wikis ("Banner art" in [BANNERS.md](BANNERS.md)): the picture on the wiki's banner page, HSR's `Splash Screen <banner name>.png`, and Endfield's `<name> banner.png` and `<name> issue.png`. The sources below are for picking by hand. Used by `scripts/art/banner-art.py`, which saves shrunken copies in the app (640x360 WebP, about 30 kB
each), so opening the site never fetches art from anywhere else.

| Game | Source | Size | Notes |
| --- | --- | --- | --- |
| Genshin | HoYoLAB wish notice (`image_list`), or the notice board's `banner` field | 1200x675, 1080x533 | One picture per banner |
| HSR | fandom `Splash Screen <banner name>.png` (characters), `<banner name> <start date>.png` (Light Cones; `_1`, `_2` when there are several; only after the launch). Before that: `Light Cone <name> Artwork.png`, 904x1260, upright. HoYoLAB and the notice board only have a combined picture and strips | 2560x1440; 1408x798 | Named after the banner, so easy to match |
| ZZZ | HoYoLAB channel notice | 1920x1080 | One per banner, but which is which has to be looked at |
| HI3 | HoYoLAB debut posts for battlesuits and gear, reruns too: search for the first one (below). Battlesuit pictures without a background: fandom `<battlesuit>.png` | 1200x675, 800x400; 960x660 | The last picture of a debut post shows the weapon and stigmata |
| Endfield | Official news notices (`web-static.hg-cdn.com`) | 1600x900 | One notice per banner; big files (2 MB) |
| Arknights | arknights.wiki.gg `EN_<banner name>_banner.png`, `EN_Standard_Pool_<n>_banner.png`, `EN_Kernel_<n>_banner.png` | 1200x655 | Has standard and kernel ones; found through the `Headhunting/Banners` page's image list |
| Arknights | GitHub `ArknightsAssets/ArknightsAssets2`, branch `en`: `assets/dyn/[[en]]/arts/ui/homebanners/gacha/pic<banner id, lower case>.png` | 467x239 | From the game files; the id is the one in `gacha_table.json`. No kernel ones seen. Its `ui/gacha/<id>/` folder has the large backgrounds |

- Fandom and endfield.wiki.gg have banner pictures too (1200 to 1600 wide), good for old banners. Fandom gives other sites a small replacement unless the image has `referrerpolicy="no-referrer"`, and the wiki.gg sites refused some requests that came from another site: don't link to them directly.
- **HI3** (built 2026-12-26, in `scripts/hi3/`): HoYoLAB search (below) for the item's name, official account only, oldest post with "debut" or "coming soon" in its title and no "outfit".
  - Battlesuits: the "S-rank battlesuit" post's second picture. AstralOps: fandom `<name> (AstralOp).png` or `<name>.png`, no background.
  - Weapons: the last picture of their battlesuit's post has the weapon in the left panel, then the stigmata. A weapon that came later (Divine Key) isn't in it: that panel shows the battlesuit's older weapon. Those have their own "Divine Key" post or a picture in "Update Content Preview", in no fixed place. Fandom `<weapon> (5) (Icon).png` always shows the right weapon, but is only 128x113. Divine Keys' stigmata are on fandom as `<set> (T).png` (720x720), a battlesuit's own set isn't.
  - Not usable: fandom's `Supply Banners` category (stops in 2020). The 9.1 patch notes and maintenance post don't list reruns, so they can't replace Marisa's calendar.
- Standard banners: fandom `Stellar Warp`, `Wanderlust Invocation 2020-11-11`, `Star-Studded Cast`; endfield.wiki.gg `Basic Headhunting banner`. Endfield weapon issues: `<name> issue`.
- **Genshin namecards** (checked 2026-12-29): fandom `Category:Character Namecards` lists the friendship ones, titled `<character>: <name>`. Pictures: `Namecard Background <title without the colon>.png` (840x400, full art) and `Namecard Banner <same>.png` (1024x140, already fades out to the left). All 124 are there, everyone in our list but the Traveler, who has no friendship; `Achievement: Orbits` (two stars) and `Achievement: Time Apart` (Aether and Lumine) are about the twins. 7.3's were up on launch day. Two use another name than ours: Childe (Tartaglia) and Itto (Arataki Itto).
- **Genshin profile art** (checked 2026-12-29): fandom `<character> Profile.png`, transparent, 1320px high and 2004 to 2800px wide, cut at the thighs. All 124 are there, but not Aether and Lumine: theirs come from `Character Traveler As Heaven and Earth Are Made Anew Full Wish.png` (transparent, 1176x800, the two don't touch). Full bodies are `<character> Portrait.png`, some on white.
- **ZZZ agent art** (checked 2027-01-01): fandom `Agent <full name> Portrait.png` (everyone, full body, cut out, no common framing), `Mindscape <full name> Default / Partial / Full.png` (1080px high, cut out; Pyrois' are `Mindscape Pyrois (Belle)` and `(Wise)`). Details in [CHARACTER-ART.md](CHARACTER-ART.md).
- HoYoLAB search, for older posts: `https://bbs-api-os.hoyolab.com/community/search/wapi/search/post?keyword=<words>&game_id=<1 HI3, 2 Genshin, 6 HSR, 8 ZZZ>&page_size=20` (only `game_id=1` tested). Keep to official accounts (HI3: 147839994).
- Fandom's picture server failed Python's certificate check on 2026-12-24 (the certificate itself is valid), so the script downloads with curl.
- Arkpedia serves its own stored copies (`assets.arkpedia.net`, file names like the wiki's banner names). Where it got them isn't shown.
- Using official art and logos was decided on 2026-12-24. What the publishers allow and ask for (read 2027-01-01): [FAN-CONTENT.md](FAN-CONTENT.md).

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

## Screen sharing

- Windows slow after sharing a window: [Microsoft's issue](https://github.com/microsoft/Windows.UI.Composition-Win32-Samples/issues/122) (fixed in 24H2, not in Windows 10) · [how the cause was found](https://marekfiser.com/blog/windows-10-slow-start-menu-after-screen-sharing/), with measurements per browser · Chromium's code: `CaptureFrame` and `SelectSource` in [wgc_capturer_win.cc](https://webrtc.googlesource.com/src/+/refs/heads/main/modules/desktop_capture/win/wgc_capturer_win.cc). Checked 2026-12-27.

## Announcements of new characters, weapons and artifacts

- **Characters** (official): posts by uid 1015537 on HoYoLAB with "◆ Name:" and "◆ Constellation:" lines (`userPost`, then `getPostFull`, as above; the list cuts the text off). The element's line has many labels: Vision, Gnosis, Moon Wheel,
  Stellar Linchpin, "???". No weapon or rarity. Checked 2026-12-29: from 5.3 to 7.3 every new character had one, 2 to 9 days into the patch before theirs. Older ones look different.
  Each has three pictures (`image_list`): 1200x675, a square one and a tall one. HoYoLAB crops and shrinks them itself: `?x-oss-process=image/crop,x_430,y_20,w_400,h_400/resize,w_160/format,webp`.
- **ZZZ's agents** (official): posts by uid 219270333 on HoYoLAB titled "Agent Record | <name>", two per agent: a video, and a poster of 1440x5112 (sometimes longer) with attribute and specialty as icons under the name. `userPost` already has title and picture. Checked 2027-01-01: every new agent from 2.1 to 3.5 had them, 12 days before to 9 days after the start of the patch before theirs.
- **Weapons and artifacts** (official, same account as the characters; 3.7 to 7.3, checked 2026-12-29), in days before the patch:
  - "New Weapon Overview" (30 patches): 3 to 8, mostly 5; 7 or 8 in 2026. "New Artifact Overview" (10 patches, only when there are new sets): 3 to 8; 6 to 8 in 2026.
  - They have the official pictures, on clean backgrounds, but as infographics: names, level 90 stats and the effect at refinement 1 are in the picture, not in text.
  - Weapons of a patch's second half often get a "Part II" or "Phase II" post, about 2 weeks into the patch (4.1, 4.7, 5.0, Luna I, Luna IV, Luna VII).
- **Don't use sites with the game's files** (Nanoka and the like) for anything that isn't out: they have pictures and stats before HoYoverse shows them.
- **Nanoka can be gone any day**, like other sites with the games' files. `sources.yml` checks it daily and opens a GitHub issue after a week without it. It has Genshin, HSR and ZZZ, but not HI3, Arknights or Endfield.
- **ZZZ: the game's character select pictures:** `https://static.nanoka.cc/assets/zzz/IconRoleSelect<number>.webp` (256x250, slanted), with the number from `icon` in `zzz/<live>/character.json`; outfits are `<number>_01` and up. Checked against the game 2027-01-01.
- **ZZZ: the attributes' text colors:** the `<color=#...>` tags in the skill texts of `zzz/<live>/en/character/<id>.json` on `static.nanoka.cc`. One code per attribute, the same for all 65 agents (2027-01-01). Frost has Ice's, Auric Ink has Ether's.
- **ZZZ: the sets the game recommends per agent** aren't on the wiki. `https://static.nanoka.cc/manifest.json` has the `live` version of each game (the others aren't out: don't use them), then `zzz/<live>/character.json`, `equipment.json` and `en/character/<id>.json` (`fairy_recommend`, `alt_build[0].suit_list`; not `slot4` and `slot2`, which differ from what the game shows). Tested. No login; unofficial, so it can be gone one day.

## Character builds

- Genshin, who was buffed and when: fandom `Category:Additional Talents`; each page has `character` and `{{Change History|<version>}}`. Checked 2026-12-27 against `gi.yatta.moe/api/v2/en/avatar` (`buff: true`): the same 14.
- ZZZ, who was buffed and when: fandom `Category:Potential Vision Skills`, the pages "Potential Awakening: ..." and "Awakened Potential: ..." (`agent`, `{{Change History|<version>}}`). Checked 2027-01-01 against the official "Potential Activation" posts on HoYoLAB: the same 13. Each agent's `<name>/Change History` page says it too ("was added to the Potential Vision system").
- Genshin: [Genshin Helper Team's sheet](https://docs.google.com/spreadsheets/d/1gNxZ2xab1J6o1TuNVWMeLOZ7TPOqrsf3SshP5DLvKzI/edit). Weapons, sets and stats per character, as free text. Its changelog says it stopped on June 24, 2026 (6.6) and moved to a new website, linked at the top of each tab. Checked 2026-12-27: 9 of 125 characters missing.
