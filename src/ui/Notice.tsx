import { useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { closeNotice, getNotices, onNotice } from './notices'
import { Toast } from './UndoBar'

/** The messages from setNotice, in the same bars as an undo, newest at the bottom. Each closes by itself. */
export function Notice() {
  const notices = useSyncExternalStore(onNotice, getNotices)
  if (!notices.length) return null
  return createPortal(
    <div className="toast-stack">
      {notices.map((n) => (
        <Toast key={n.id} change={n} ms={8000} onClose={() => closeNotice(n.id)}>
          <span className="wraps">{n.text}</span>
        </Toast>
      ))}
    </div>,
    document.body,
  )
}
