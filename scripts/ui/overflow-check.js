// Finds text and buttons that stick out of their box, on every page at many window widths.
// Run it after layout changes, with realistic data loaded, from the console of the dev server's page:
//   const { check } = await import('/scripts/ui/overflow-check.js'); await check()
// Pages inside a tab, like one character's builds: await check(undefined, ['/game/genshin/loadouts/Amber'])
// It only looks: nothing is clicked or saved. Takes about a minute.

// Close together: things often only stick out just before the layout changes its number of columns.
const WIDTHS = [...Array.from({ length: 56 }, (_, i) => 340 + i * 20), 1600, 1920]

const wait = (ms) => new Promise((done) => setTimeout(done, ms))

/** The nearest thing around an element that looks like a box, or null when something on the way cuts off or scrolls. */
function boxOf(el, win) {
  for (let up = el; up && up !== win.document.body; up = up.parentElement) {
    const s = win.getComputedStyle(up)
    if (s.overflowX !== 'visible' || s.position === 'fixed') return null
    if (s.display === 'inline') continue
    if (parseFloat(s.borderRightWidth) > 0 || s.backgroundColor !== 'rgba(0, 0, 0, 0)' || up.tagName === 'MAIN') return up
  }
  return null
}

function look(win, found, where) {
  const doc = win.document
  const width = win.innerWidth
  const report = (el, text, by) => {
    const key = `${where} | ${el.closest('[class]')?.className ?? el.tagName} | ${text.replace(/\d+/g, '0')}`
    const old = found.get(key)
    if (old) {
      old.widths.push(width)
      old.by = Math.max(old.by, Math.round(by))
    }
    else found.set(key, { where, in: el.closest('[class]')?.className ?? el.tagName, text, by: Math.round(by), widths: [width] })
  }
  const test = (el, rects, text, box) => {
    const r = box?.getBoundingClientRect()
    if (!r) return
    const by = Math.max(...rects.filter((x) => x.width).map((x) => Math.max(x.right - r.right, r.left - x.left)))
    if (by > 1) report(el, text, by)
  }
  const texts = doc.createTreeWalker(doc.querySelector('main') ?? doc.body, NodeFilter.SHOW_TEXT)
  while (texts.nextNode()) {
    const node = texts.currentNode
    const el = node.parentElement
    if (!node.data.trim() || el.closest('option, svg') || !el.checkVisibility({ visibilityProperty: true })) continue
    const range = doc.createRange()
    range.selectNodeContents(node)
    test(el, [...range.getClientRects()], node.data.trim(), boxOf(el, win))
  }
  for (const el of doc.querySelectorAll('main :is(button, select, input, .tag, .chip)')) {
    if (el.checkVisibility({ visibilityProperty: true })) test(el, [el.getBoundingClientRect()], `<${el.tagName.toLowerCase()}> ${el.ariaLabel ?? el.textContent}`.slice(0, 60), boxOf(el.parentElement, win))
  }
  const root = doc.scrollingElement
  if (root.scrollWidth > root.clientWidth + 1) report(doc.body, 'the page itself scrolls sideways', root.scrollWidth - root.clientWidth)
}

export async function check(widths = WIDTHS, only) {
  const { GAMES } = await import('/src/games/index.ts')
  const { gameTabs, gamePath } = await import('/src/games/tabs.ts')
  const pages = only ?? ['/', '/?view=events', '/settings', ...GAMES.flatMap((g) => gameTabs(g).map((t) => gamePath(g, t.id)))]
  const found = new Map()
  const queue = [...pages]
  const worker = async () => {
    const frame = document.createElement('iframe')
    frame.style.cssText = 'position:fixed;left:0;top:0;height:900px;width:1280px;border:0;opacity:0;pointer-events:none;z-index:-1'
    frame.src = '/'
    document.body.append(frame)
    await new Promise((done) => (frame.onload = done))
    for (let page = queue.shift(); page; page = queue.shift()) {
      frame.style.width = '1280px'
      frame.contentWindow.location.hash = `#${page}`
      await wait(700)
      if (!frame.contentDocument.querySelector('main h1')) found.set(page, { where: page, text: 'the page did not load', widths: [] })
      for (const w of widths) {
        frame.style.width = `${w}px`
        await wait(16)
        look(frame.contentWindow, found, page)
      }
    }
    frame.remove()
  }
  await Promise.all([worker(), worker(), worker()])
  return { pages: pages.length, widths: widths.length, problems: [...found.values()] }
}
