// Short messages at the bottom of the window, on any page: for news about something that's no longer
// on screen. Shown by Notice.tsx, a few at a time.
import type { SharedWindow } from '../lib/screen'

export interface NoticeText {
  id: number
  text: string
}

/** More than this at once, and the oldest goes. */
const MOST = 3

let open: NoticeText[] = []
let nextId = 0
const listeners = new Set<() => void>()

function show(next: NoticeText[]) {
  open = next
  listeners.forEach((tell) => tell())
}

/** Adds a message under the ones that are open. One that's open already starts its time over instead. */
export const setNotice = (text: string) => show([...open.filter((n) => n.text !== text), { id: nextId++, text }].slice(-MOST))
export const closeNotice = (id: number) => show(open.filter((n) => n.id !== id))
export const getNotices = () => open
export function onNotice(tell: () => void) {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

/** For when a window was picked anyway, where that slows Windows down (`windowSharingLeaks`). */
export function warnIfLeaking(shared: SharedWindow) {
  if (shared.leaks) setNotice('Sharing a window can slow down the Start menu and Alt+Tab on this version of Windows. Sharing the entire screen avoids it.')
}
