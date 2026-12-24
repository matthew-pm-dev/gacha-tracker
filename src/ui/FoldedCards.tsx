import { useEffect, useRef, useState, type ReactNode } from 'react'

const SHOWN = 2
/** How much of the next card peeks out, so it's clear there are more. */
const PEEK = 0.2

/**
 * A grid of cards that folds up when the cards are stacked in one column (narrow screens): the first
 * two, the top of the third, and an arrow to show the rest. With cards side by side it's just the grid.
 */
export function FoldedCards({ className, cards, noun }: { className: string; cards: ReactNode[]; noun: string }) {
  const grid = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  // Where to cut the list off and how much of that is the peek; null when it isn't one long column.
  const [cut, setCut] = useState<{ height: number; peek: number } | null>(null)

  useEffect(() => {
    const el = grid.current
    if (!el) return
    const measure = () => {
      const items = [...el.children] as HTMLElement[]
      const next = items[SHOWN]
      if (!next || items[1].offsetTop === items[0].offsetTop) return setCut(null)
      const peek = Math.round(next.offsetHeight * PEEK)
      setCut({ height: next.offsetTop - items[0].offsetTop + peek, peek })
    }
    const watch = new ResizeObserver(measure)
    watch.observe(el)
    return () => watch.disconnect()
  }, [cards.length])

  const folded = !!cut && !open
  return (
    <div>
      <div className="fold" style={folded ? { height: cut.height } : undefined}>
        <div className={className} ref={grid}>
          {cards.map((c, i) => (
            // Cards that are cut off can't be reached with Tab until the list is opened.
            <div key={i} className="fold-card" inert={folded && i >= SHOWN}>
              {c}
            </div>
          ))}
        </div>
      </div>
      {cut && (
        <button className={folded ? 'fold-toggle folded' : 'fold-toggle'} style={folded ? { marginTop: -cut.peek, paddingTop: cut.peek } : undefined} aria-expanded={open} onClick={() => setOpen(!open)}>
          <span>{open ? 'Show fewer' : `Show all ${cards.length} ${noun}`}</span>
          <svg viewBox="0 0 16 10" width="16" height="10" aria-hidden="true">
            <path d={open ? 'M2 8l6-6 6 6' : 'M2 2l6 6 6-6'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}
    </div>
  )
}
