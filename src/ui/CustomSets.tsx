import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { checkSet, placeFor, SET_STYLES, tidySet, type CustomSet, type UnknownPiece } from '../calc/customsets'
import { db } from '../db/db'
import { deleteCustomSet, saveCustomSet } from '../db/loadouts'
import { newId } from '../lib/id'
import { PlaceholderIcon } from './GearPieces'
import type { GearGame } from './gearText'
import type { UnknownPieces } from './useUnknownPiece'

/**
 * The player's own artifact sets, for ones the app doesn't have yet. `found`: a piece the reader didn't know, to add to
 * one of them or to a new one; it closes once that's saved.
 */
export function CustomSets({ game, found, onClose }: { game: GearGame; found?: UnknownPiece; onClose: (saved: boolean) => void }) {
  const { gameId, cfg } = game
  const real = game.sets.filter((s) => !s.style)
  const sets = game.sets.filter((s): s is CustomSet => !!s.style)
  const dialog = useRef<HTMLDialogElement>(null)
  const saved = useRef(false)
  const withFound = (s: CustomSet): CustomSet => (found ? { ...s, pieces: { ...s.pieces, [found.slot]: found.name } } : s)
  const blank = (): CustomSet => withFound({ id: newId(), name: found?.set ?? '', pieces: {}, style: SET_STYLES[sets.length % SET_STYLES.length] })
  const [draft, setDraft] = useState<CustomSet | null>(() => {
    if (!found) return null
    const place = placeFor(game.sets, found)
    return place.kind === 'ask' && place.likely ? withFound(place.likely) : blank()
  })
  /** How many saved artifacts are of each set. */
  const uses = useLiveQuery(async () => {
    const count: Record<string, number> = {}
    for (const p of await db.gear.where({ gameId }).toArray()) count[p.set] = (count[p.set] ?? 0) + 1
    return count
  }, [gameId])
  useEffect(() => {
    dialog.current?.showModal()
    // Adding a found piece to a new set: only the set's name is left to type.
    const name = dialog.current?.querySelector<HTMLInputElement>('.set-name input')
    if (name && !name.value) name.focus()
  }, [])

  const isNew = !!draft && !sets.some((s) => s.id === draft.id)
  const { error, notes } = draft ? checkSet(draft, [...real, ...sets.filter((s) => s.id !== draft.id)]) : { notes: [] }
  const label = (slot: string) => cfg.slots.find((s) => s.id === slot)?.label ?? slot
  const close = () => dialog.current?.close()
  return (
    <dialog ref={dialog} className="custom-sets" onClose={() => onClose(saved.current)}>
      <form
        className="purchase-form"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!draft || error) return
          await saveCustomSet(gameId, tidySet(draft))
          saved.current = true
          if (found) close()
          else setDraft(null)
        }}
      >
        <div className="form-head">
          <h2>{!draft ? 'Custom sets' : found ? 'Add this artifact' : isNew ? 'New set' : 'Edit set'}</h2>
          <button type="button" className="icon" onClick={close} aria-label="Close">
            ✕
          </button>
        </div>
        {!draft && (
          <>
            <p className="hint">For artifact sets the app doesn't have yet. Sets that are in the game get added to the app by themselves. Yours stay in this browser and in your backups.</p>
            <ul className="set-list">
              {sets.map((s) => {
                const n = uses?.[s.name] ?? 0
                const isOut = real.some((r) => r.name === s.name)
                return (
                  <li key={s.id}>
                    <PlaceholderIcon game={game} style={s.style} slot={cfg.slots[0].id} />
                    <span>
                      <b>{s.name}</b>
                      <small className="muted">{isOut ? 'The app has this set now, so you can delete yours.' : `${Object.keys(s.pieces).length} of ${cfg.slots.length} pieces · ${n ? `${n} saved ${n === 1 ? 'artifact' : 'artifacts'}` : 'not used yet'}`}</small>
                    </span>
                    <div className="set-buttons">
                      {!isOut && (
                        <button type="button" onClick={() => setDraft(s)}>
                          Edit
                        </button>
                      )}
                      <button
                        type="button"
                        className="danger"
                        onClick={() => {
                          const kept = n > 0 && !isOut ? `\n\nBuilds keep their artifacts of it (${n}), but without pictures and piece names until you add a set with this name again.` : ''
                          if (confirm(`Delete your set “${s.name}”?${kept}`)) void deleteCustomSet(gameId, s.id)
                        }}
                      >
                        Delete
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
            <button type="button" className="primary" onClick={() => setDraft(blank())}>
              + New set
            </button>
          </>
        )}
        {draft && (
          <>
            {found && sets.length > 0 && (
              <label>
                Add it to
                <select value={isNew ? '' : draft.id} onChange={(e) => setDraft(withFound(sets.find((s) => s.id === e.target.value) ?? blank()))}>
                  <option value="">A new set</option>
                  {sets.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                      {s.pieces[found.slot] ? ` (instead of “${s.pieces[found.slot]}”)` : ''}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label className="set-name">
              Set name
              <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </label>
            <div className="set-styles" role="radiogroup" aria-label="Placeholder picture">
              {SET_STYLES.map((style) => (
                <label key={style} title={style}>
                  <input type="radio" name="style" checked={draft.style === style} aria-label={style} onChange={() => setDraft({ ...draft, style })} />
                  <PlaceholderIcon game={game} style={style} slot={found?.slot ?? cfg.slots[0].id} />
                </label>
              ))}
            </div>
            <p className="hint">{found ? `Check that ${found.set ? 'the names were' : 'the name was'} read right.` : 'Type the names exactly as the game shows them: that is how the app recognizes a piece.'} {found?.set ? 'The other pieces are added by themselves when you click them in the game.' : 'You can fill in the others later.'}</p>
            {cfg.slots.map(({ id }) => (
              <label key={id} className={found?.slot === id ? 'found' : undefined}>
                {label(id)}
                <input value={draft.pieces[id] ?? ''} onChange={(e) => setDraft({ ...draft, pieces: { ...draft.pieces, [id]: e.target.value } })} />
              </label>
            ))}
            {notes.map((n) => (
              <p key={n} className="hint warn">
                {n}
              </p>
            ))}
            <div className="recruit-actions">
              <button className="primary" disabled={!!error}>
                Save set
              </button>
              <button type="button" onClick={() => (found ? close() : setDraft(null))}>
                Cancel
              </button>
              {error && <small className="muted why">{error}</small>}
            </div>
          </>
        )}
      </form>
    </dialog>
  )
}

/** Under the message about a piece the app doesn't know. */
export function AddUnknown({ pieces }: { pieces: UnknownPieces }) {
  if (!pieces.unknown) return null
  return (
    <button type="button" className="primary add-unknown" onClick={pieces.add}>
      Add to a custom set
    </button>
  )
}
