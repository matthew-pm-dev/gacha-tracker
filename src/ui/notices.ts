// A short message at the bottom of the window, on any page: for news about something that's no longer
// on screen. Shown by Notice.tsx.
import type { SharedWindow } from '../lib/screen'

export interface NoticeText {
  text: string
}

let current: NoticeText | null = null
const listeners = new Set<() => void>()

export function setNotice(text: string | null) {
  current = text === null ? null : { text }
  listeners.forEach((tell) => tell())
}
export const getNotice = () => current
export function onNotice(tell: () => void) {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

/** For when a window was picked anyway, where that slows Windows down (`windowSharingLeaks`). */
export function warnIfLeaking(shared: SharedWindow) {
  if (shared.leaks) setNotice('Sharing a window can slow down the Start menu and Alt+Tab on this version of Windows. Sharing the entire screen avoids it.')
}
