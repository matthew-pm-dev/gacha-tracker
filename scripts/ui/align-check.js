// Finds icons that sit too low, too high or off center. For the browser's console, on the page to check (dev server):
//
//   const { check } = await import('/scripts/ui/align-check.js')
//   console.table(await check())
//
// It measures what can be seen, not boxes: the drawn part of an icon or sign, and the capitals of the text beside it.
// - An icon beside text belongs on the middle of the capitals (`low` above 0: too low).
// - An icon or sign alone in a button belongs in the middle of it, and so does a button's text with its icon (`right` above 0: too far right).
// Only what's off by more than `limit` pixels is listed. Not everything listed is wrong: look at it.

/** One or two signs by themselves, drawn by a font. Not "…", which belongs on the line. */
const SIGNS = /^[^\p{L}\p{N}\s.,:;()'"“”%·…-]{1,2}$/u
const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true })

const fontOf = (el) => {
  const s = getComputedStyle(el)
  return `${s.fontStyle} ${s.fontWeight} ${s.fontSize} ${s.fontFamily}`
}
/** What's drawn of a text, around its starting point. Measured ten times as large: at its own size the numbers are rounded to whole pixels. */
const measure = (el, text) => {
  canvas.font = fontOf(el).replace(/([\d.]+)px/, (_, size) => `${size * 10}px`)
  const t = canvas.measureText(text)
  return { left: t.actualBoundingBoxLeft / 10, right: t.actualBoundingBoxRight / 10, up: t.actualBoundingBoxAscent / 10, down: t.actualBoundingBoxDescent / 10 }
}
/** Where the line under a text's letters is. Only the browser knows, also when a sign comes from another font, so something empty is put on that line for a moment. */
function baselineOf(text) {
  const wrap = document.createElement('span')
  const probe = document.createElement('span')
  probe.style.cssText = 'display:inline-block;width:0;height:0;margin:0;padding:0;border:0'
  text.replaceWith(wrap)
  wrap.append(probe, text)
  const line = probe.getBoundingClientRect().bottom
  const range = document.createRange()
  range.selectNodeContents(text)
  const top = range.getClientRects()[0]?.top ?? 0
  wrap.replaceWith(text)
  return line - top
}
const seen = (r) => r.width > 0 && r.height > 0
const box = (left, top, right, bottom) => ({ left, top, right, bottom, x: (left + right) / 2, y: (top + bottom) / 2 })
const around = (list) => box(Math.min(...list.map((b) => b.left)), Math.min(...list.map((b) => b.top)), Math.max(...list.map((b) => b.right)), Math.max(...list.map((b) => b.bottom)))

const drawn = new Map()
/** The part of a picture that isn't see-through, in shares of its size. */
async function inkOf(src) {
  if (drawn.has(src)) return drawn.get(src)
  const img = new Image()
  img.src = src
  let ink = { l: 0, t: 0, r: 1, b: 1 }
  try {
    await img.decode()
    const w = (canvas.canvas.width = Math.min(128, img.naturalWidth || 128))
    const h = (canvas.canvas.height = Math.max(1, Math.round((w * (img.naturalHeight || 1)) / (img.naturalWidth || 1))))
    canvas.clearRect(0, 0, w, h)
    canvas.drawImage(img, 0, 0, w, h)
    const { data } = canvas.getImageData(0, 0, w, h)
    let [l, t, r, b] = [w, h, 0, 0]
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++)
        if (data[(y * w + x) * 4 + 3] > 60) {
          l = Math.min(l, x)
          r = Math.max(r, x + 1)
          t = Math.min(t, y)
          b = Math.max(b, y + 1)
        }
    if (r > l) ink = { l: l / w, t: t / h, r: r / w, b: b / h }
  } catch {
    // Can't be read: its box counts.
  }
  drawn.set(src, ink)
  return ink
}
const part = (r, i) => box(r.left + r.width * i.l, r.top + r.height * i.t, r.left + r.width * i.r, r.top + r.height * i.b)

function svgInk(svg) {
  const boxes = []
  for (const shape of svg.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse, text')) {
    if (shape.closest('defs, mask, clipPath')) continue
    const s = getComputedStyle(shape)
    if (s.display === 'none' || (s.fill === 'none' && s.stroke === 'none')) continue
    const b = shape.getBBox()
    const m = shape.getScreenCTM()
    const pad = s.stroke === 'none' ? 0 : (parseFloat(s.strokeWidth) || 0) / 2
    const a = new DOMPoint(b.x - pad, b.y - pad).matrixTransform(m)
    const z = new DOMPoint(b.x + b.width + pad, b.y + b.height + pad).matrixTransform(m)
    boxes.push(box(a.x, a.y, z.x, z.y))
  }
  return boxes.length ? around(boxes) : undefined
}

/** Icons drawn with ::before or ::after have no box that can be asked for, so a real element takes their place while it's measured. */
function standIns(root) {
  const undo = []
  const off = document.createElement('style')
  off.textContent = '.align-b::before, .align-a::after { display: none !important }'
  document.head.append(off)
  undo.push(() => off.remove())
  for (const el of root.querySelectorAll('*'))
    for (const [pseudo, cls] of [['::before', 'align-b'], ['::after', 'align-a']]) {
      const s = getComputedStyle(el, pseudo)
      if (s.content === 'none' || s.content === 'normal' || s.display === 'none' || s.position === 'fixed') continue
      const text = /^"(.*)"$/.exec(s.content)?.[1] ?? ''
      const size = parseFloat(s.width)
      const masked = (s.maskImage && s.maskImage !== 'none') || s.backgroundImage.startsWith('url')
      if (!text && !(masked && size > 3 && size < 48)) continue
      const span = document.createElement('span')
      for (const p of s) span.style.setProperty(p, s.getPropertyValue(p))
      span.textContent = text
      span.dataset.align = masked ? (/url\("(.*?)"\)/.exec(s.maskImage !== 'none' ? s.maskImage : s.backgroundImage)?.[1] ?? '') : ''
      if (pseudo === '::before') el.prepend(span)
      else el.append(span)
      el.classList.add(cls)
      undo.push(() => {
        span.remove()
        el.classList.remove(cls)
      })
    }
  return () => undo.reverse().forEach((u) => u())
}

/** What's in an element, line by line: words by their capitals, icons and signs by what's drawn. */
async function contents(el) {
  const words = []
  const icons = []
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT)
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (n.nodeType === 1) {
      const r = n.getBoundingClientRect()
      if (!seen(r) || r.width > 48 || n.parentElement.closest('svg')) continue
      if (n.tagName === 'svg') {
        const ink = svgInk(n)
        if (ink) icons.push({ ink, what: 'svg' })
      } else if (n.tagName === 'IMG') icons.push({ ink: part(r, await inkOf(n.src)), what: n.src.split('/').pop().split('?')[0] })
      else if (n.dataset.align) icons.push({ ink: part(r, await inkOf(n.dataset.align)), what: '::before/after' })
      continue
    }
    const parent = n.parentElement
    if (!n.data.trim() || parent.closest('svg, option, select') || getComputedStyle(parent).visibility === 'hidden') continue
    const fs = parseFloat(getComputedStyle(parent).fontSize)
    const down = baselineOf(n)
    walk.currentNode = n
    for (const m of n.data.matchAll(/\S+/g)) {
      const range = document.createRange()
      range.setStart(n, m.index)
      range.setEnd(n, m.index + m[0].length)
      const r = range.getClientRects()[0]
      if (!r || !seen(r)) continue
      const t = measure(parent, m[0])
      const base = r.top + down
      const cap = measure(parent, 'H').up
      if (SIGNS.test(m[0])) icons.push({ ink: box(r.left - t.left, base - t.up, r.left + t.right, base + t.down), what: m[0] })
      else words.push({ ink: box(r.left, base - cap, r.right, base), text: m[0], base, fs })
    }
  }
  return { words, icons }
}

const nameOf = (el) => el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className ? '.' + el.className.replace(/ ?align-[ab]/g, '').trim().split(/\s+/).join('.') : '')

export async function check({ root = document.body, limit = 0.6, skip = '.look-bar' } = {}) {
  const undo = standIns(root)
  const out = []
  try {
    const done = new Set()
    const report = (row) => {
      const key = [row.in, row.icon, row.low, row.right].join()
      if (!done.has(key)) out.push(row)
      done.add(key)
    }
    const visible = (el) => !el.closest(skip) && seen(el.getBoundingClientRect()) && getComputedStyle(el).visibility !== 'hidden'
    // Icons beside text on the same line, within the nearest element that has both.
    const holders = new Set()
    for (const i of root.querySelectorAll('svg, img, [data-align]')) {
      let p = i.parentElement
      while (p && p !== root && !p.textContent.trim()) p = p.parentElement
      if (p && p !== root && p.getBoundingClientRect().height < 90) holders.add(p)
    }
    for (const b of root.querySelectorAll('button, a, label, summary, h1, h2, h3, h4, b, strong, small, p, span, li')) if (/[^\p{L}\p{N}\s.,:;()'"%·-]/u.test([...b.childNodes].filter((n) => n.nodeType === 3).map((n) => n.data).join(''))) holders.add(b)
    for (const el of holders) {
      if (!visible(el)) continue
      const { words, icons } = await contents(el)
      for (const i of icons) {
        const near = words
          .filter((w) => w.ink.bottom > i.ink.top && w.ink.top < i.ink.bottom)
          .map((w) => ({ w, gap: Math.max(w.ink.left - i.ink.right, i.ink.left - w.ink.right, 0) }))
          .sort((a, b) => a.gap - b.gap)[0]
        if (!near || near.gap > 20) continue
        const low = i.ink.y - near.w.ink.y
        if (Math.abs(low) > limit) report({ in: nameOf(el), icon: i.what, text: near.w.text, low: +low.toFixed(1), below: +(i.ink.bottom - near.w.ink.bottom).toFixed(1), size: +(i.ink.bottom - i.ink.top).toFixed(1) })
      }
    }
    // Whatever is in a button belongs in the middle of it.
    for (const el of root.querySelectorAll('button, a.button, .tag, .beta-tag, .upcoming-tag')) {
      const r = el.getBoundingClientRect()
      if (!visible(el) || r.height > 60) continue
      const { words, icons } = await contents(el)
      const all = [...words, ...icons].map((c) => c.ink)
      if (!all.length || r.width > 320) continue
      const s = getComputedStyle(el)
      if (s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.borderTopWidth === '0px') continue
      const main = words.length ? around(words.map((w) => w.ink)) : around(all)
      const whole = around(all)
      const low = main.y - (r.top + r.bottom) / 2
      const right = whole.x - (r.left + r.right) / 2
      if (Math.abs(low) > limit + 0.3 || Math.abs(right) > limit + 0.3) report({ in: `inside ${nameOf(el)}`, icon: icons.map((i) => i.what).join(' '), text: words.map((w) => w.text).join(' ').slice(0, 24), low: +low.toFixed(1), right: +right.toFixed(1), size: +(whole.bottom - whole.top).toFixed(1) })
    }
  } finally {
    undo()
  }
  return out.sort((a, b) => Math.abs(b.low) - Math.abs(a.low))
}
