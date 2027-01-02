import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import type { GearWords } from '../games/gear/types'
import { canFloat } from '../lib/floating'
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

/**
 * Whether the overlay, a small window that stays on top of the game, comes and goes with the sharing. It has its own X.
 * After that, or when the browser didn't open it, there's a button to get it back.
 */
export function OverlaySwitch({ screen }: { screen: GearScreen }) {
  if (!canShareScreen() || !canFloat()) return null
  return (
    <>
      <button type="button" role="switch" aria-checked={screen.useOverlay} className="switch" title="Shows what to do in a small window on top of the game" onClick={() => screen.setUseOverlay(!screen.useOverlay)}>
        Use overlay
        <span className="track" aria-hidden="true" />
      </button>
      {screen.sharing && screen.useOverlay && screen.overlayGone && (
        <button type="button" onClick={() => void screen.openOverlay()}>
          Reopen overlay
        </button>
      )}
    </>
  )
}

/** The big box to glance at while playing, also in the browser tab's title. `beta`: says that beta mode is on. `children`: more about the message, only shown with it. `slots`, `note` and `floatButton`: for the overlay, the slots, what's wrong with the piece that's open, and a button about the message. `floatForm`: takes the place of all that. */
export function GearStatus({ screen, words, message, beta, slots, note, floatButton, floatForm, children }: { screen: GearScreen; words: GearWords; message: GearMessage; beta?: boolean; slots: ReactNode; note?: ReactNode; floatButton?: ReactNode; floatForm?: ReactNode; children?: ReactNode }) {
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
      <div role="status" className={`gear-status ${status.look ?? ''}`} data-idle={(!screen.sharing && screen.state.kind !== 'error') || undefined} data-sign={/^[✓←]/.test(status.title) || undefined}>
        <b>{status.title.startsWith('← ') ? <><span className="text-sign">←</span> {status.title.slice(2)}</> : status.title}</b>
        <p>{status.text}</p>
        {status === message && children}
      </div>
      {screen.floating &&
        createPortal(
          floatForm || (
          <div className={`float-status ${status.look ?? ''}`}>
            <div className="float-head">
              <b>{status.title}</b>
              <p>{(status === message && note) || (status.short ?? (status.look === 'warn' && status.text))}</p>
              {status === message && floatButton}
            </div>
            <div className="float-body">{slots}</div>
            <small className={screen.state.kind === 'nothing' ? 'unseen' : undefined}>
              {beta && <span className="beta-tag">Beta</span>}{' '}
              {screen.state.kind === 'nothing' ? `Can't see ${words.aPiece}'s stats. If one is open, move this window off them.${words.unseen ? ` ${words.unseen}` : ''}` : `Don't cover the ${words.piece}'s stats or the Equip button, or the app can't read them.`}
            </small>
          </div>
          ),
          screen.floating,
        )}
      <div className="gear-hints">
        {screen.useOverlay && <p className="hint">The overlay needs the game in borderless. In true fullscreen, the game may cover it.</p>}
        {!screen.sharing && <LeakNote />}
        {screen.sharing && (
          <p className="hint">
            Something read wrong?{' '}
            <button type="button" className="link" onClick={screen.savePicture}>
              Save a picture of what the app sees
            </button>
          </p>
        )}
      </div>
    </>
  )
}
