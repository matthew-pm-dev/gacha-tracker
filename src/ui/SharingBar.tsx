import { useEffect, useState, useSyncExternalStore } from 'react'
import { getSharing, getSharingStopped, onSharing } from '../lib/screen'

const WHAT: Record<string, string> = { monitor: 'your entire screen', window: 'a window', browser: 'a browser tab' }
const LINGER_MS = 3000 // how long it says that sharing stopped
const LEAVE_MS = 300 // the slide up, in index.css

/**
 * The bar on top of every page while the screen is shared, with a button that stops it. It follows `shareWindow`
 * by itself, so whatever shares the screen gets it. The browser tab's icon has a dot meanwhile. When sharing stops,
 * however that happens, it says so for a moment and slides away.
 */
export function SharingBar() {
  const sharing = useSyncExternalStore(onSharing, getSharing)
  const last = useSyncExternalStore(onSharing, getSharingStopped)
  // The ones that slide away or are gone. One from before this page was opened isn't news anymore.
  const [leaving, setLeaving] = useState(last)
  const [gone, setGone] = useState(last)
  const stopped = !sharing && last !== gone ? last : null
  const on = !!sharing

  useEffect(() => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!on || !icon) return
    const before = icon.href
    icon.href = './favicon-sharing.svg'
    return () => {
      icon.href = before
    }
  }, [on])

  useEffect(() => {
    if (!stopped) return
    let timer: ReturnType<typeof setTimeout> | undefined
    // Only counts while the page can be seen: closing the game also stops the sharing.
    const count = () => {
      clearTimeout(timer)
      if (document.hidden) return
      timer = setTimeout(() => {
        setLeaving(stopped)
        timer = setTimeout(() => setGone(stopped), LEAVE_MS)
      }, LINGER_MS)
    }
    count()
    document.addEventListener('visibilitychange', count)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', count)
    }
  }, [stopped])

  const look = sharing ? 'sharing-bar' : stopped ? `sharing-bar stopped${leaving === stopped ? ' leaving' : ''}` : undefined
  // The status is always there, even when empty: screen readers only announce changes to one they already know.
  return (
    <div className={look}>
      <div>
        <span role="status">
          {sharing ? (
            <>
              <b>Sharing {WHAT[sharing.surface ?? ''] ?? 'your screen'}</b> · {sharing.usedFor}
            </>
          ) : (
            stopped && (
              <>
                <b>Sharing stopped</b> {stopped.why ?? `· ${stopped.usedFor}`}
              </>
            )
          )}
        </span>
        {sharing && (
          <button type="button" onClick={sharing.end}>
            Stop sharing
          </button>
        )}
      </div>
    </div>
  )
}
