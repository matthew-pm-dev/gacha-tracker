import { useEffect, type ReactNode } from 'react'
import { canShareScreen } from '../lib/screen'
import type { GearMessage } from './gearText'
import { LeakNote } from './LeakNote'
import type { GearScreen } from './useGearScreen'

/** What the box says: trouble with the picture first, then how the work is going. */
function describe({ state: s, sharing }: GearScreen, message: GearMessage): GearMessage {
  if (s.kind === 'starting' && !sharing) return { title: 'Getting ready…', text: message.text }
  if (s.kind === 'error') return { title: 'Problem', text: s.message, look: 'warn' }
  if (!sharing && s.kind === 'idle' && s.note) return { title: 'Not sharing', text: s.note, look: 'warn' }
  if (!sharing) return { title: 'Share the game window', text: message.text }
  if (s.kind === 'paused') return { title: 'Paused', text: 'No picture is coming. Is the game minimized?', look: 'warn' }
  return message
}

/** Starts and stops sharing, in one place. Nothing to click there while playing, so it's out of the way. */
export function ShareButton({ screen }: { screen: GearScreen }) {
  if (!canShareScreen()) return null
  if (screen.sharing)
    return (
      <button type="button" onClick={screen.stop}>
        Stop sharing
      </button>
    )
  return (
    <button type="button" className="primary" disabled={screen.state.kind === 'starting'} onClick={() => void screen.share()}>
      Share game window
    </button>
  )
}

/** The big box to glance at while playing, also in the browser tab's title. `children`: more about the message, only shown with it. */
export function GearStatus({ screen, message, children }: { screen: GearScreen; message: GearMessage; children?: ReactNode }) {
  const status = describe(screen, message)
  useEffect(() => {
    const before = document.title
    document.title = status.title
    return () => {
      document.title = before
    }
  }, [status.title])
  if (!canShareScreen()) return <p className="hint">This browser can't share a window, so the game can't be read here.</p>
  return (
    <>
      <div role="status" className={`gear-status ${status.look ?? ''}`}>
        <b>{status.title}</b>
        <p>{status.text}</p>
        {status === message && children}
      </div>
      {!screen.sharing && <LeakNote />}
      {screen.sharing && (
        <p className="hint">
          Something read wrong?{' '}
          <button type="button" className="link" onClick={screen.savePicture}>
            Save a picture of what the app sees
          </button>
        </p>
      )}
    </>
  )
}
