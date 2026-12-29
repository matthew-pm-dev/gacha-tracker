# Reading a game's screen: lessons

What building the recruitment helper (December 2026) taught us, for the next feature that reads the game live:
pull autofill (4.6 in [PLAN.md](../PLAN.md)) and other utilities. How that helper itself works is in
[UTILITIES.md](UTILITIES.md).

## What to reuse

| Piece | Where | Notes |
|---|---|---|
| Sharing a window | `shareWindow` in `src/lib/screen.ts` | Knows nothing about any game. Calls back 5 times a second (or as often as asked), also while the app's tab is hidden |
| Showing that it's on | `src/ui/SharingBar.tsx` | Nothing to do: `shareWindow` turns on the bar and the tab icon's dot. See below |
| Reading text | `readLine` in `src/lib/ocr.ts` | One line at a time; `only` limits the characters |
| The loop | `src/ui/recruitReader.ts` | Made for recruitment. `gearReader.ts` is the second one: quicker, with several text readers and combined pictures. The better start for text that changes fast |
| Finding things in a picture | `src/calc/recruitscreen.ts` | Pure functions on pixels, so they can be tested |
| Screenshots instead of sharing | `src/ui/ScreenshotButton.tsx` | Picked as a file or pasted with Ctrl+V. Give every reader this, for people who don't want to share. Clips can be any size, and leave things out |
| Messages | `setNotice`, and the "still sharing" popup in `RecruitHelper.tsx` | |

## The shape that works

1. **Glance** (5 times a second): compare small copies of only the parts that matter with the last ones. Cheap.
   Anything told by color (picked, selected) comes straight from this, without reading text.
2. **Wait until it settles**: when it looks different, wait until two glances in a row match. Otherwise it reads
   halfway through a fade.
3. **Read** the text once it has settled, and about once a second anyway.
4. **Check** what was read against what the game can show. Reject everything else.
5. **Report** only changes, and always say what is and isn't being read.

Report the quick things first. Picks felt laggy only because they waited for the timer's text.

## The sharing bar

While anything is shared, every page has a blue bar on top: what is shared (the entire screen, a window), what for, and a stop button.
The browser tab's icon has a blue dot (`public/favicon-sharing.svg`), for when another tab is in front.

- It follows `shareWindow`, so a new feature gets it by itself. Never call `getDisplayMedia` anywhere else. `usedFor` is the name in the bar.
- Its button calls `onEnd(true)`: clean up as for any other end, but without a message that sharing was stopped in the browser.
- **When sharing stops**, however that happens, the bar turns a bit darker, says so for 3 seconds and slides up. The seconds only count while the
  page can be seen. When the app stops it by itself, give `stop` the reason ("because you left the Loadouts tab"): the bar shows it.
- It can't be closed without stopping, and pushes the page down instead of covering it. Anything `sticky` at the top needs
  `var(--sharing-bar)` added to its `top`.
- Blue on purpose: red, orange and yellow mean that something is wrong.
- A web page can't draw on the game or around it. Only an always-on-top window could ("Not tried yet").

## Speed

Measured on one PC, so only a guide:

- Text: about 20 to 30 ms per short line. Five tags took about 100 ms. The first read also loads about 7 MB.
- Something told by color, from click to screen: 0.05 to 0.3 seconds.
- New text on screen: about half a second after it stops moving.
- Waiting for two equal readings a second apart is what costs time. Avoid needing it: see "Not tried yet".
- Shrink the picture while drawing it (`grab(width)`). Copying a whole large window each time is slow.

## What it costs

The recruitment helper while sharing, measured December 2026 on a 6-core desktop processor from 2014. The screen was
made up, so the browser's own work capturing a real game, and any effect on its frame rate, aren't included.

| | 1920×1080 | 2560×1440 |
|---|---|---|
| Processor, by Windows' count (it misses short bursts) | about 6% of one core | about 8% of one core |
| Processor at worst (counts waiting as work) | about 28% of one core | about 40% of one core (estimate) |
| A glance, 5 times a second | 38 ms | 57 ms |
| A full check, once a second | 120 ms | about 150 ms (estimate) |

- Memory: very roughly 50 to 100 MB. The text reader's part is freed by `closeOcr`, on leaving the page, not when
  sharing stops.
- It grows with the size of the game's window, and with every line of text: 20 lines take about a second.
- Things on screen for less than about half a second can be missed.
- Run one reader at a time, and only while it's needed.

## Windows gets slow after sharing a window

Before Windows 11 24H2, sharing **one window** from a Chromium browser makes the Start menu, taskbar and Alt+Tab slower and
slower, and it stays that way after sharing stops and the browser is closed. Only restarting Explorer (or the PC) clears it.

- **Why:** Windows never forgets a "capture item" made for a window (`CreateForWindow`), and Explorer calls every forgotten one
  whenever any window changes. Chromium makes a new one for every picture. So it grows with pictures a second × time shared.
  Fixed in 24H2, maybe in some 23H2, never in Windows 10. Sources: "Screen sharing" in [REFERENCES.md](REFERENCES.md).
- **The app can't undo it**, and stopping properly doesn't prevent it. What it does (`leaksHere` in `src/lib/screen.ts`): on those versions
  the browser offers the entire screen first, which reportedly doesn't leak, and is asked for half as many pictures. `LeakNote` says what to pick,
  and a message follows when a window is picked anyway.
- **Entire screen** needs the game in fullscreen or borderless: the artifact reader expects the panel at a fixed place. Closing or minimizing the game doesn't
  end or pause the sharing then.
- The browser reports 24H2 as platform version 19, and 22H2 as 15. If it won't say, the app assumes the worst.
- `shareWindow` allows one share at a time, and `stop` lets go of everything (`screen.test.ts`).

Tried on an affected Windows: the entire screen left Explorer's work per window as it was. One minute of sharing a window made it several times higher.

**Test**, on an affected Windows. Save open work first; step 3 makes the PC sluggish on purpose.

1. Restart Explorer (Task Manager, Windows Explorer, Restart) and run `scripts/ui/explorer-check.ps1` two or three times. The first is often
   higher. Healthy was about 5 to 35 ms of work per window.
2. **Entire screen:** in Loadouts, share the entire screen for 2 minutes, scan at least 10 builds, and stop and share again 5 times. Stop, close the browser, run the script
   again: about the same as in step 1. Open the Start menu, right-click the taskbar and press Alt+Tab: no delay.
3. **To compare, one window:** the same for 1 minute, ignoring the advice. Expected: clearly more work per window, also after closing the browser.
   If not, this Windows has the fix.
4. Restart Explorer again.

## Accuracy

- **Known answers beat good reading.** Matching against a list of names, or accepting only possible values, fixes most
  mistakes. Allow few wrong letters: half of one name can look like another (Supporter and Support).
- **Find things by color and arrangement**, not fixed positions, so window size and title bar don't matter. Then place
  the rest relative to what was found.
- **Prepare each piece**: cut it out, enlarge it (text about 90 to 120 pixels high), make it black on white, leave a margin.
- **Game screens move.** Dust drifting over the timer spoiled about 1 reading in 5. Keeping only shapes as tall as a
  digit, moving them together, and allowing only digits brought it to about 1 in 75.
- **Wide gaps make the reader invent characters.** Close them up.
- **One reading is never proof.** A new value counts after two equal readings; "can't read" only after several misses.
- **The mouse pointer is part of the game's picture**, so it can't be left out. Detect the covered part, keep the last
  clear reading if the rest is unchanged, and tell the user.
- **Never mix old and new.** After a change, forget what was read before instead of filling gaps with it. A wrong
  answer is worse than none.

## Learned from the artifact builds

- **Combining pictures works.** White text with bright things drifting by: keep the darkest value of every pixel. Five pictures at 15 a second
  cleared every line that couldn't be read alone.
- **Several text readers at once** (`openReaders`): three read six lines in about 0.1 seconds. Let them read something first; the first few lines are slow.
- **Copy only the part that's needed** (`grabPart`): a tenth of a 2560×1440 window takes 4 ms.
- **A player's recording is the best test:** play it in a `<video>` and share its `captureStream()`. Keep the page visible, or it slows down.

## Testing

- A clean fake window hides the real problems: the flickering timer passed every test and failed in the game. Fakes need
  drifting specks, fades, a large window (2560×1440) and something covering a part.
- Get a real screenshot early, and test by adding noise to it at several sizes.
- Fake sharing by replacing `navigator.mediaDevices.getDisplayMedia` with a canvas's `captureStream()`. For a single
  picture, use the screenshot button.
- Record every state over 10 to 20 seconds. A single check misses flicker.
- Tests can't replace a try in the real game.
- Screenshots of a game can show account details. Keep them in `tmp/` and never commit them.

## Technical traps

- A hidden tab's timers are slowed down, so the loop's timer is in a worker, and pictures come from
  `MediaStreamTrackProcessor` (Chromium only; elsewhere a `<video>`, which may stop while hidden).
- Turning a canvas into a file (`toBlob`, `convertToBlob`) can wait a full second in a hidden tab, and Tesseract does
  that with any canvas it's given: new tags took 6 seconds. `readLine` hands it a simple gray picture file made by hand
  instead (PGM, `src/lib/pgm.ts`): 17 to 36 ms a line, hidden or not. Not a BMP: the library converts those, slowly.
- That wait comes and goes. When testing it, time `toBlob` in the same run to be sure it's happening.
- Switching to another browser tab hides the app but doesn't stop the sharing; leaving the page inside the app does.
- Tesseract's files are served from our own site. The odd `?file=` in `ocr.ts` is needed, because the library adds a
  file name to the address.
- Results can arrive after sharing stopped. Number each run and drop late ones (`run` in the reader).
- After several quick edits the dev server can serve half-written files: touch them and reload.

## For the user

- The browser asks which window to share every time. A minimized game sends no pictures. Phones can't share, but can
  read a screenshot.
- Stop sharing when leaving the page, and ask after a while if it seems forgotten. Keep the last results on screen.
- Messages that change must not move the page: same size in every state.
- The user looks at the game, not the app. Make the important thing readable at a glance; the tab's title helps too.
- **Only look.** Never click, type or read the game's memory or files. Say that pictures stay on the device.

## Not tried yet

- **Comparing shapes instead of reading text**, for digits and fixed labels in a known font. Probably faster and steadier.
- **Results on top of the game**, in a small always-on-top window.

## Before starting a new reader

1. Get real screenshots: normal, with the pointer over it, in the middle of an animation, and at two window sizes.
2. List what can be told by color or position alone, and what really needs reading.
3. List every possible value, and how to spot an impossible one.
4. Try a bare page that only reads and prints, in the real game, before building anything around it.

For pull autofill also: the same result can be on screen for a while, or come up twice in a row for real, so decide how
to tell a new pull from one already logged. Manual logging stays a full alternative ([PULL-TRACKER.md](PULL-TRACKER.md)).
