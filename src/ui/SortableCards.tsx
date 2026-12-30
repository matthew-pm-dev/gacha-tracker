import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { cardsPerRow } from '../calc/eventcards'
import { moveInStack, moveToColumn } from '../calc/teams'

interface Props {
  cards: { id: string; name: string; card: ReactNode }[]
  /** `columns`: the same by column, for cards that have those. */
  onReorder: (ids: string[], columns: string[][]) => void
  /** How they're laid out: the Overview's grid, or one below the other. */
  className?: string
  /** Small cards that are only a button: dragged from anywhere, also on touch screens, and moved with the arrow keys on the button itself. */
  noGrip?: boolean
  /** The mouse can also drag a card by the buttons in it, for cards that are mostly buttons. */
  byButtons?: boolean
  /** The cards' ids by column, for columns that have nothing to do with each other: a card stays in its own. On narrow screens they can be below each other. */
  columns?: string[][]
  /** Ids of cards that always come after the others in their column, or before them (`first`). They can't be dragged past those. */
  group?: { ids: string[]; first: boolean }
}

/** Moved this far (pixels), a press is a drag and not a click. */
const DRAG_FROM = 6
/** A card dragged this close to the window's top or bottom scrolls the page. */
const SCROLL_EDGE = 60

const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

function moved(ids: string[], id: string, to: number): string[] {
  const rest = ids.filter((x) => x !== id)
  return [...rest.slice(0, to), id, ...rest.slice(to)]
}

/**
 * The Overview's cards, or a character's builds, which can be dragged into another order: with the mouse from anywhere on the card, on touch
 * screens (where dragging the card scrolls the page) by its handle. The handle also takes the arrow keys.
 */
export function SortableCards({ cards, onReorder, className = 'game-cards', noGrip = false, byButtons = false, columns, group }: Props) {
  const given = columns ?? [cards.map((c) => c.id)]
  const givenKey = JSON.stringify(given)
  // The order while dragging, and after it until the saved order arrives.
  const [local, setLocal] = useState<{ columns: string[][]; over: string } | null>(null)
  const [dragging, setDragging] = useState<string | null>(null)
  // The saved order changed: done with ours, or a later reset to the order before the drag would bring it back.
  if (local && local.over !== givenKey) setLocal(null)
  const placed = local?.over === givenKey ? local.columns : given
  const order = placed.flat()
  const orderKey = JSON.stringify(placed)

  const grid = useRef<HTMLDivElement>(null)
  const slots = useRef(new Map<string, HTMLElement>())
  const places = useRef(new Map<string, { x: number; y: number }>())
  /** Keeps the dragged card under the pointer; its place in the grid changes as the others make room. */
  const follow = useRef<{ id: string; place: () => void } | null>(null)
  const stop = useRef<(() => void) | null>(null)

  useEffect(() => () => stop.current?.(), [])

  // Places change with the window too, and nothing should slide for that.
  useEffect(() => {
    const watch = new ResizeObserver(() => {
      for (const [id, el] of slots.current) places.current.set(id, { x: el.offsetLeft, y: el.offsetTop })
    })
    watch.observe(grid.current!)
    return () => watch.disconnect()
  }, [])

  // The other cards slide to their new places.
  const lastOrder = useRef(orderKey)
  useLayoutEffect(() => {
    const reordered = lastOrder.current !== orderKey
    lastOrder.current = orderKey
    for (const [id, el] of slots.current) {
      const was = places.current.get(id)
      const is = { x: el.offsetLeft, y: el.offsetTop }
      places.current.set(id, is)
      if (!reordered || id === follow.current?.id || !was || still() || (was.x === is.x && was.y === is.y)) continue
      el.animate([{ transform: `translate(${was.x - is.x}px, ${was.y - is.y}px)` }, { transform: 'none' }], { duration: 160, easing: 'ease-out' })
    }
    follow.current?.place()
  })

  /** With columns: whether they're next to each other. Not seen from the cards, which can all be in one. */
  const sideBySide = () => !!columns && getComputedStyle(grid.current!).gridTemplateColumns.split(' ').length > 1

  const grouped = (next: string[][]) => (group ? next.map((c) => [...c].sort((a, b) => (Number(group.ids.includes(a)) - Number(group.ids.includes(b))) * (group.first ? -1 : 1))) : next)

  function press(e: PointerEvent<HTMLElement>, id: string) {
    if ((e.target as Element).closest('input, select')) return // selecting text in a card isn't dragging it
    const onGrip = (e.target as Element).closest('.card-grip')
    if (cards.length < 2 || e.button !== 0 || stop.current || (!onGrip && !noGrip && (e.pointerType !== 'mouse' || (!byButtons && (e.target as Element).closest('button'))))) return
    const el = slots.current.get(id)!
    const pointer = e.pointerId
    const from = { x: e.pageX, y: e.pageY, left: el.offsetLeft, top: el.offsetTop }
    let at = { x: e.clientX, y: e.clientY }
    let now = placed
    const show = (to: string[][]) => {
      const next = grouped(to)
      if (JSON.stringify(next) !== JSON.stringify(now)) setLocal({ columns: (now = next), over: givenKey })
    }
    let started = false
    let frame = 0

    const place = () => {
      const x = at.x + window.scrollX - from.x + from.left - el.offsetLeft
      const y = at.y + window.scrollY - from.y + from.top - el.offsetTop
      el.style.transform = `translate(${x}px, ${y}px)`
    }
    const update = () => {
      place()
      const box = grid.current!.getBoundingClientRect()
      const x = at.x - box.left + grid.current!.offsetLeft
      const y = at.y - box.top + grid.current!.offsetTop
      if (sideBySide()) {
        const c = Math.max(0, Math.min(now.length - 1, Math.floor(((at.x - box.left) / box.width) * now.length)))
        const bottom = (s: HTMLElement) => s.offsetTop + s.offsetHeight
        const over = now[c].findIndex((o) => y >= slots.current.get(o)!.offsetTop && y <= bottom(slots.current.get(o)!))
        const last = now[c].at(-1)
        const below = last === undefined || y > bottom(slots.current.get(last)!)
        // From the places before the drag: what it only passed on the way goes back to its own.
        if (over >= 0 ? now[c][over] !== id : below && last !== id) show(moveToColumn(placed, id, c, over >= 0 ? over : now[c].length - (now[c].includes(id) ? 1 : 0)))
        return
      }
      const ids = now.flat()
      const column = [...slots.current.values()].every((s) => s.offsetLeft === el.offsetLeft)
      for (const [other, slot] of slots.current) {
        if (other === id || x < slot.offsetLeft || x > slot.offsetLeft + slot.offsetWidth || y < slot.offsetTop || y > slot.offsetTop + slot.offsetHeight) continue
        // Past a taller one only once the pointer would be on the dragged card's new place, or the two keep trading places.
        const down = ids.indexOf(other) > ids.indexOf(id)
        if (column && (down ? y < slot.offsetTop + slot.offsetHeight - el.offsetHeight : y > slot.offsetTop + el.offsetHeight)) break
        show(columns ? moveInStack(placed, id, now.findIndex((c) => c.includes(other)), ids.indexOf(other)) : [moved(ids, id, ids.indexOf(other))])
        break
      }
    }
    const scroll = () => {
      const by = at.y < SCROLL_EDGE ? -10 : at.y > window.innerHeight - SCROLL_EDGE ? 10 : 0
      if (by) {
        window.scrollBy(0, by)
        update()
      }
      frame = requestAnimationFrame(scroll)
    }
    const onMove = (m: globalThis.PointerEvent) => {
      if (m.pointerId !== pointer) return
      at = { x: m.clientX, y: m.clientY }
      if (!started) {
        if (Math.hypot(m.pageX - from.x, m.pageY - from.y) < DRAG_FROM) return
        started = true
        follow.current = { id, place }
        setDragging(id)
        document.body.classList.add('dragging-card')
        window.getSelection()?.removeAllRanges()
        // Behind a dialog, the page stays where it is.
        if (!el.closest('dialog')) frame = requestAnimationFrame(scroll)
      }
      update()
    }
    const end = (save: boolean) => {
      stop.current = null
      cancelAnimationFrame(frame)
      for (const [type, fn] of listeners) window.removeEventListener(type, fn as EventListener)
      if (!started) return
      follow.current = null
      document.body.classList.remove('dragging-card')
      const lifted = el.style.transform
      el.style.transform = ''
      if (!still()) el.animate([{ transform: lifted }, { transform: 'none' }], { duration: 160, easing: 'ease-out' })
      setDragging(null)
      if (save && JSON.stringify(now) !== givenKey) onReorder(now.flat(), now)
      else setLocal(null)
      // Letting go of a card isn't a click on it.
      const noClick = (c: MouseEvent) => {
        c.preventDefault()
        c.stopPropagation()
      }
      window.addEventListener('click', noClick, { capture: true, once: true })
      setTimeout(() => window.removeEventListener('click', noClick, { capture: true }), 0)
    }
    const onKey = (k: globalThis.KeyboardEvent) => {
      if (k.key !== 'Escape') return
      if (started) k.preventDefault() // only stops the drag, and doesn't close the dialog it's in
      end(false)
    }
    const listeners = [
      ['pointermove', onMove],
      ['pointerup', (u: globalThis.PointerEvent) => u.pointerId === pointer && end(true)],
      ['pointercancel', (u: globalThis.PointerEvent) => u.pointerId === pointer && end(false)],
      ['keydown', onKey],
    ] as const
    for (const [type, fn] of listeners) window.addEventListener(type, fn as EventListener)
    stop.current = () => end(false)
  }

  function onGripKey(e: KeyboardEvent, id: string) {
    const by = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : 0
    if (!by || dragging) return
    e.preventDefault()
    let next: string[][]
    if (sideBySide()) {
      const column = placed.findIndex((c) => c.includes(id))
      const row = placed[column].indexOf(id)
      const sideways = e.key === 'ArrowLeft' || e.key === 'ArrowRight'
      const to = placed[column + (sideways ? by : 0)]
      if (!to || (!sideways && !to[row + by])) return
      next = moveToColumn(placed, id, placed.indexOf(to), sideways ? Math.min(row, to.length) : row + by)
    } else {
      const to = order.indexOf(id) + by
      if (to < 0 || to >= order.length) return
      next = columns ? moveInStack(placed, id, placed.findIndex((c) => c.includes(order[to])), to) : [moved(order, id, to)]
    }
    next = grouped(next)
    if (JSON.stringify(next) === orderKey) return
    setLocal({ columns: next, over: givenKey })
    onReorder(next.flat(), next)
  }

  /** Its place among the columns. Which applies, this or the order, is in index.css. */
  const placeOf = (id: string) => {
    const column = placed.findIndex((c) => c.includes(id))
    return { '--column': column + 1, '--row': placed[column]?.indexOf(id) + 1 }
  }

  return (
    // Which of the two applies depends on the page's width (index.css).
    <div className={className} ref={grid} style={{ '--of-2': cardsPerRow(cards.length, 2), '--of-3': cardsPerRow(cards.length, 3) } as CSSProperties}>
      {/* Moved with CSS, so the page isn't rebuilt under the pointer; always in the given order otherwise. */}
      {cards.map(({ id, name, card }) => (
        <div
          key={id}
          ref={(el) => {
            if (el) slots.current.set(id, el)
            return () => void slots.current.delete(id)
          }}
          className={`card-slot${dragging === id ? ' dragged' : ''}`}
          style={{ order: order.indexOf(id), ...(columns && placeOf(id)) } as CSSProperties}
          onPointerDown={(e) => press(e, id)}
          onDragStart={(e) => e.preventDefault()}
          onKeyDown={noGrip ? (e) => onGripKey(e, id) : undefined}
        >
          {card}
          {cards.length > 1 && !noGrip && (
            <button type="button" className="card-grip" aria-label={`Move ${name}`} title="Drag to move" onKeyDown={(e) => onGripKey(e, id)}>
              <svg viewBox="0 0 10 16" width="10" height="16" fill="currentColor" aria-hidden="true">
                {[3, 8, 13].flatMap((y) => [2.5, 7.5].map((x) => <circle key={`${x} ${y}`} cx={x} cy={y} r="1.4" />))}
              </svg>
            </button>
          )}
        </div>
      ))}
    </div>
  )
}
