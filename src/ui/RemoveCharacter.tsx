import { useRef, type ReactNode } from 'react'
import { createSnapshot } from '../db/backup'
import { removeFromRoster } from '../db/loadouts'
import type { Loadout } from '../db/types'
import type { GameId } from '../games/types'

/** Takes a character off the tab with all their builds, after asking. `hidden`: builds that aren't shown, which go too without a mention. `children`: other rare things, beside its link. */
export function RemoveCharacter({ gameId, character, builds, hidden, onRemoved, children }: { gameId: GameId; character: string; builds: Loadout[]; hidden: Loadout[]; onRemoved: () => void; children?: ReactNode }) {
  const dialog = useRef<HTMLDialogElement>(null)
  // Opening the dialog focuses its first button, which would be the one that deletes.
  const cancel = useRef<HTMLButtonElement>(null)
  const ask = () => {
    dialog.current?.showModal()
    cancel.current?.focus()
  }
  const remove = async () => {
    const all = [...builds, ...hidden]
    if (all.length) await createSnapshot(`Before removing ${character}`)
    await removeFromRoster(gameId, character, all)
    onRemoved()
  }
  return (
    <>
      <p className="remove-character">
        {children}
        <button type="button" className="link" onClick={() => (builds.length ? ask() : void remove())}>
          Remove {character}
          {builds.length > 0 && '…'}
        </button>
      </p>
      <dialog ref={dialog} className="name-build">
        <div className="purchase-form">
          <h2>Remove {character}?</h2>
          <p>
            This also deletes {builds.length === 1 ? 'their build' : `all ${builds.length} of their builds`}: {builds.map((b) => (b.element ? `${b.name} (${b.element})` : b.name)).join(', ')}. Nothing changes in the game.
          </p>
          <p className="hint">Changed your mind later? There's a restore point from just before in Backups & settings, for a while.</p>
          <div className="recruit-actions">
            <button type="button" className="danger" onClick={() => void remove()}>
              Remove
            </button>
            <button ref={cancel} type="button" onClick={() => dialog.current?.close()}>
              Cancel
            </button>
          </div>
        </div>
      </dialog>
    </>
  )
}
