import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { checkSet, placeFor, SET_STYLES, setsWith, suggestSet, tidySet, type CustomSet, type UnknownPiece } from '../calc/customsets'
import { ownerOf } from '../calc/loadouts'
import { createSnapshot } from '../db/backup'
import { db } from '../db/db'
import { deleteCustomSet, mergeCustomSet, movePieces, removePieces, saveCustomSet } from '../db/customsets'
import { newId } from '../lib/id'
import { PlaceholderIcon } from './GearPieces'
import { isKnown, type GearGame } from './gearText'
import { PickSet, UnknownArtifacts } from './UnknownArtifacts'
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
  const saves = useLiveQuery(async () => {
    const [gear, builds] = await Promise.all([db.gear.where({ gameId }).toArray(), db.loadouts.where({ gameId }).toArray()])
    return { gear, builds }
  }, [gameId])
  const gear = saves?.gear ?? []
  const buildsWith = (ids: string[]) => (saves?.builds ?? []).filter((l) => Object.values(l.pieces).some((id) => ids.includes(id))).map((l) => `${ownerOf(l)}: ${l.name}`)
  const idsOf = (set: CustomSet) => gear.filter((p) => p.set === set.name).map((p) => p.id)
  /** The set the player wants to delete, while asking about it. */
  const [deleting, setDeleting] = useState<CustomSet | null>(null)
  const remove = async (set: CustomSet, withPieces = false) => {
    if (withPieces) await createSnapshot(`Before deleting the set ${set.name}`)
    await deleteCustomSet(gameId, set, withPieces)
    setDeleting(null)
  }
  const unknown = gear.filter((p) => !isKnown(game, p.set))
  const [picked, setPicked] = useState<string[]>([])
  /** What's being moved to another set: all of one of theirs, or the picked artifacts of an unknown one. */
  const [moving, setMoving] = useState<CustomSet | 'picked' | null>(null)
  const movingIds = moving === 'picked' ? picked : moving ? idsOf(moving) : []
  const movingPieces = gear.filter((p) => movingIds.includes(p.id))
  const targets = setsWith(game.sets, movingPieces.map((p) => p.slot)).filter((s) => s !== moving)
  const oldNames = [...new Set(movingPieces.map((p) => p.set))]
  const likely = moving === 'picked' ? (oldNames.length === 1 ? suggestSet(targets, { name: oldNames[0] }) : undefined) : moving ? suggestSet(targets, moving) : undefined
  const move = async (to: string) => {
    if (!moving) return
    await createSnapshot(`Before moving artifacts to ${to}`)
    if (moving === 'picked') await movePieces(gameId, picked, to)
    else await mergeCustomSet(gameId, moving, to)
    setPicked([])
    setMoving(null)
  }
  const removePicked = async () => {
    const n = buildsWith(picked).length
    if (!confirm(`Delete ${picked.length === 1 ? 'this artifact' : `these ${picked.length} artifacts`}? ${n ? `The slots in ${n === 1 ? '1 build' : `${n} builds`} become empty. ` : ''}A restore point is made first.`)) return
    await createSnapshot('Before deleting artifacts')
    await removePieces(gameId, picked)
    setPicked([])
  }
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
          <h2>{deleting ? `Delete “${deleting.name}”?` : moving ? `Move ${movingIds.length === 1 ? '1 artifact' : `${movingIds.length} artifacts`} to…` : !draft ? 'Custom sets' : found ? 'Add this artifact' : 'Edit set'}</h2>
          <button type="button" className="icon" onClick={close} aria-label="Close">
            ✕
          </button>
        </div>
        {moving && (
          <>
            {moving !== 'picked' && <p className="hint">All artifacts of “{moving.name}” go to the set you pick, and “{moving.name}” is deleted. A restore point is made first.</p>}
            <PickSet game={game} sets={targets} likely={likely} onPick={(to) => void move(to)} onCancel={() => setMoving(null)} />
          </>
        )}
        {deleting && saves && <DeleteSet count={idsOf(deleting).length} builds={buildsWith(idsOf(deleting))} onDelete={(withPieces) => void remove(deleting, withPieces)} onCancel={() => setDeleting(null)} />}
        {!draft && !deleting && !moving && (
          <>
            <p className="hint">For artifact sets the app doesn't have yet. Sets that are in the game get added to the app by themselves, and yours with the same name are then merged into them. Yours stay in this browser and in your backups.</p>
            {!sets.length && <p>None yet. When you add a build and click an artifact the app doesn't know, it offers to add its set.</p>}
            <ul className="set-list">
              {sets.map((s) => {
                const n = idsOf(s).length
                const now = suggestSet(real, s)
                return (
                  <li key={s.id}>
                    <PlaceholderIcon game={game} style={s.style} slot={cfg.slots[0].id} />
                    <span>
                      <b>{s.name}</b>
                      <small className="muted">{`${Object.keys(s.pieces).length} of ${cfg.slots.length} pieces · ${n ? `${n} saved ${n === 1 ? 'artifact' : 'artifacts'}` : 'not used yet'}`}</small>
                      {now && <small className="muted">Looks like “{now.name}”, which is in the app now.</small>}
                    </span>
                    <div className="set-buttons">
                      <button type="button" onClick={() => setDraft(s)}>
                        Edit
                      </button>
                      {n > 0 && (
                        <button type="button" title="Moves its artifacts to another set" onClick={() => setMoving(s)}>
                          Move to…
                        </button>
                      )}
                      <button type="button" className="danger" onClick={() => setDeleting(s)}>
                        Delete
                      </button>
                    </div>
                  </li>
                )
              })}
            </ul>
            {unknown.length > 0 && <UnknownArtifacts game={game} pieces={unknown} usedBy={(id) => buildsWith([id])} picked={picked} onPick={setPicked} onMove={() => setMoving('picked')} onDelete={() => void removePicked()} />}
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

/** Asks before deleting a set, and what to do with its artifacts when builds have some. */
function DeleteSet({ count, builds, onDelete, onCancel }: { count: number; builds: string[]; onDelete: (withPieces: boolean) => void; onCancel: () => void }) {
  return (
    <>
      {count > 0 && (
        <>
          <p>
            {count === 1 ? '1 artifact' : `${count} artifacts`} of this set {count === 1 ? 'is' : 'are'} in {builds.length === 1 ? 'a build' : `${builds.length} builds`}: {builds.join(', ')}.
          </p>
          <p className="hint">
            <b>Keep them:</b> the builds stay as they are. The artifacts become “Unknown set” and can't be equipped until you put them in another set.
            <br />
            <b>Remove them:</b> their slots in those builds become empty. A restore point is made first.
          </p>
        </>
      )}
      <div className="recruit-actions">
        <button type="button" className={count ? 'primary' : 'danger'} onClick={() => onDelete(false)}>
          {count ? 'Delete set, keep artifacts' : 'Delete'}
        </button>
        {count > 0 && (
          <button type="button" className="danger" onClick={() => onDelete(true)}>
            Delete set and artifacts
          </button>
        )}
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </>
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
