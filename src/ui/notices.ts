// A short message at the bottom of the window, on any page: for news about something that's no longer
// on screen. Shown by Notice.tsx.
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
