import { useEffect, useEffectEvent, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  /** What can be undone. Another one starts the time over. */
  change: object
  ms: number
  onClose: () => void
  children: ReactNode
}

/** The bar at the bottom after a change. It closes by itself; the line under it shows how long that takes. */
export function UndoBar(props: Props) {
  // Outside the page, so it always sticks to the window.
  return createPortal(<Toast {...props} />, document.body)
}

/** The bar itself, for where several are stacked (Notice.tsx). */
export function Toast({ change, ms, onClose, children }: Props) {
  const timer = useRef<HTMLDivElement>(null)
  const close = useEffectEvent(onClose)
  useEffect(() => {
    const line = timer.current?.animate([{ transform: 'scaleX(1)' }, { transform: 'scaleX(0)' }], { duration: ms, fill: 'forwards' })
    const t = setTimeout(() => close(), ms)
    return () => {
      line?.cancel()
      clearTimeout(t)
    }
  }, [change, ms])

  return (
    <div className="toast" role="status">
      {children}
      <button className="icon" onClick={onClose} aria-label="Dismiss">
        ✕
      </button>
      <div className="toast-timer" ref={timer} aria-hidden="true" />
    </div>
  )
}
