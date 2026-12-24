import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  current: string
  children: ReactNode
  className?: string
  role?: string
  'aria-label'?: string
}

/**
 * One row of tabs or buttons, like the ones under a page title. When it doesn't fit it scrolls sideways:
 * the cut-off side fades out, with an arrow to click where there's a mouse (touch screens swipe). The
 * current tab is brought to the middle so the ones next to it can be reached.
 */
export function TabBar({ current, children, className = 'tabs', ...aria }: Props) {
  const wrap = useRef<HTMLDivElement>(null)
  const bar = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const el = bar.current
    if (!el) return
    const cutOff = () => {
      wrap.current?.classList.toggle('more-left', el.scrollLeft > 1)
      wrap.current?.classList.toggle('more-right', el.scrollLeft + el.clientWidth < el.scrollWidth - 1)
    }
    const center = () => {
      const a = el.querySelector<HTMLElement>('.active')
      if (a) el.scrollLeft = a.offsetLeft - el.offsetLeft - (el.clientWidth - a.offsetWidth) / 2
      cutOff()
    }
    const watch = new ResizeObserver(center) // runs once straight away too
    watch.observe(el)
    el.addEventListener('scroll', cutOff, { passive: true })
    return () => {
      watch.disconnect()
      el.removeEventListener('scroll', cutOff)
    }
  }, [current])

  const move = (direction: 1 | -1) => {
    const el = bar.current
    el?.scrollBy({ left: direction * el.clientWidth * 0.6, behavior: 'smooth' })
  }
  // Only for the mouse: the Tab key already scrolls the row along.
  const arrow = (side: 'left' | 'right') => (
    <button type="button" className={`scroll-arrow ${side}`} tabIndex={-1} aria-hidden="true" onClick={() => move(side === 'left' ? -1 : 1)}>
      <svg viewBox="0 0 10 16" width="9" height="14">
        <path d={side === 'left' ? 'M8 2L2 8l6 6' : 'M2 2l6 6-6 6'} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </button>
  )

  return (
    <div className="scroll-wrap" ref={wrap}>
      <div className={`${className} scroll-row`} ref={bar} {...aria}>
        {children}
      </div>
      {arrow('left')}
      {arrow('right')}
    </div>
  )
}
