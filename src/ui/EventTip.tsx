import { useEffect, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Link } from 'react-router-dom'

export interface Tip {
  name: string
  /** What sort of event it is. */
  kind: string
  notes: string[]
  when: string[]
}

const WIDTH = 270
const GAP = 8
/** The tooltip was up this long: the user looked at the row, and wasn't only passing over it. */
const LOOKED_MS = 300

/** Room for a tall one below the cursor; with less than this it goes above. */
const TALL = 190

/** Right below the cursor, so the eyes don't have to go anywhere. */
function placeAt(x: number, y: number): CSSProperties {
  const left = Math.max(GAP, Math.min(x + 12, document.documentElement.clientWidth - WIDTH - GAP))
  return { width: WIDTH, left, ...(window.innerHeight - y < TALL ? { bottom: window.innerHeight - y + 10 } : { top: y + 20 }) }
}

/** Without a cursor: beside the card, so the rows above and below stay readable; on narrow screens, above or below the row. */
function placeFor(row: HTMLElement): CSSProperties {
  const r = row.getBoundingClientRect()
  const card = (row.closest('.game-card') ?? row).getBoundingClientRect()
  const page = document.documentElement.clientWidth
  const low = r.top > window.innerHeight / 2
  const beside = low ? { bottom: window.innerHeight - r.bottom } : { top: r.top }
  if (page - card.right >= WIDTH + 2 * GAP) return { width: WIDTH, left: card.right + GAP, ...beside }
  if (card.left >= WIDTH + 2 * GAP) return { width: WIDTH, left: card.left - WIDTH - GAP, ...beside }
  const width = Math.min(WIDTH, page - 2 * GAP)
  const left = Math.max(GAP, Math.min(r.left, page - width - GAP))
  return { width, left, ...(low ? { bottom: window.innerHeight - r.top + 4 } : { top: r.bottom + 4 }) }
}

/**
 * An event's row on the Overview, with a tooltip that shows at once: on mouse over, on keyboard focus, or with a tap.
 * The row is a link, so on touch screens the first tap shows the tooltip and the second one follows the link.
 */
export function TipRow({ className, to, label, tip, onSeen, children }: { className: string; to: string; label: string; tip: Tip; /** Called when the tooltip closes after the user had a look. */ onSeen?: () => void; children: ReactNode }) {
  const row = useRef<HTMLLIElement>(null)
  const [at, setAt] = useState<CSSProperties | null>(null)
  const [touched, setTouched] = useState(false)
  const open = () => setAt(placeFor(row.current!))
  const shown = !!at
  /** It goes along with the mouse, but not while dragging the card, nor over the buttons, which have tooltips of their own. */
  const follow = (e: ReactPointerEvent) => {
    if (e.pointerType !== 'mouse') return
    setAt(e.buttons || (e.target as Element).closest('.mark-buttons') ? null : placeAt(e.clientX, e.clientY))
  }

  const seen = useRef(onSeen)
  useEffect(() => {
    seen.current = onSeen
  })
  // Only once it closes, also by leaving the page, so nothing in the row changes while it's being looked at.
  useEffect(() => {
    if (!shown) return
    const since = Date.now()
    return () => {
      if (Date.now() - since >= LOOKED_MS) seen.current?.()
    }
  }, [shown])

  // It doesn't move along with the page, so it mostly closes when that moves.
  useEffect(() => {
    if (!shown) return
    const close = () => setAt(null)
    const onPress = (e: PointerEvent) => (e.pointerType === 'mouse' || !row.current?.contains(e.target as Node)) && close()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close()
    // Reaching a row with the keyboard can scroll the page: then it follows.
    const onScroll = () => (row.current?.querySelector('.name:focus-visible') ? setAt(placeFor(row.current)) : close())
    window.addEventListener('scroll', onScroll, { capture: true, passive: true })
    window.addEventListener('resize', close)
    window.addEventListener('pointerdown', onPress)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true })
      window.removeEventListener('resize', close)
      window.removeEventListener('pointerdown', onPress)
      window.removeEventListener('keydown', onKey)
    }
  }, [shown])

  return (
    <li
      ref={row}
      className={className}
      onPointerEnter={follow}
      onPointerMove={follow}
      onPointerLeave={(e) => e.pointerType === 'mouse' && setAt(null)}
      onPointerDown={(e) => setTouched(e.pointerType !== 'mouse')}
    >
      <Link
        to={to}
        className="name"
        aria-description={[tip.kind, ...tip.notes, ...tip.when].join('. ')}
        onFocus={(e) => e.currentTarget.matches(':focus-visible') && open()}
        onBlur={() => setAt(null)}
        onClick={(e) => {
          // `detail` is 0 for Enter, which always follows the link.
          if (!touched || !e.detail || shown) return
          e.preventDefault()
          open()
        }}
      >
        {label}
      </Link>
      {children}
      {at &&
        createPortal(
          <div className="event-tip" style={at} aria-hidden="true">
            <b>{tip.name}</b>
            {tip.kind && <span className="kind">{tip.kind}</span>}
            {tip.notes.map((n) => (
              <span key={n}>{n}</span>
            ))}
            {tip.when.map((w) => (
              <span key={w} className="when">
                {w}
              </span>
            ))}
            {touched && <span className="when">Tap again for the Events tab</span>}
          </div>,
          document.body,
        )}
    </li>
  )
}
