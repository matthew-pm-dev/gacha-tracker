import { useSyncExternalStore } from 'react'
import { getNotice, onNotice, setNotice } from './notices'
import { UndoBar } from './UndoBar'

/** The message from setNotice, in the same bar as an undo. It closes by itself. */
export function Notice() {
  const notice = useSyncExternalStore(onNotice, getNotice)
  if (!notice) return null
  return (
    <UndoBar change={notice} ms={8000} onClose={() => setNotice(null)}>
      <span className="wraps">{notice.text}</span>
    </UndoBar>
  )
}
