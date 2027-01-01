import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { checkSet, setsWith, suggestSet, tidySet, withOneName, type CustomSet } from '../calc/customsets'
import { ownerOf } from '../calc/loadouts'
import { createSnapshot } from '../db/backup'
import { db } from '../db/db'
import { deleteCustomSet, mergeCustomSet, movePieces, removePieces, saveCustomSet } from '../db/customsets'
import type { GearConfig, GearSet } from '../games/gear/types'
import { StylePicker } from './AddSet'
import { PlaceholderIcon } from './GearPieces'
import { countPieces, isKnown, type GearGame } from './gearText'
import { ConfirmMove, PickSet, UnknownArtifacts } from './UnknownArtifacts'

/** Manages the player's own artifact sets, for ones the app doesn't have yet. They're added in AddSet.tsx. `real`: all of the game's. */
export function CustomSets({ game, real, onClose }: { game: GearGame; real: GearSet[]; onClose: () => void }) {
  const { gameId, cfg } = game
  const sets = game.sets.filter((s): s is CustomSet => !!s.style)
  const dialog = useRef<HTMLDialogElement>(null)
  const { words } = game.cfg
  const [draft, setDraft] = useState<CustomSet | null>(null)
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
  /** The set they'd go to, while asking about it. */
  const [target, setTarget] = useState<GearSet | null>(null)
  const movingIds = moving === 'picked' ? picked : moving ? idsOf(moving) : []
  const movingPieces = gear.filter((p) => movingIds.includes(p.id))
  const targets = setsWith([...real, ...sets], movingPieces.map((p) => p.slot)).filter((s) => s !== moving)
  const oldNames = [...new Set(movingPieces.map((p) => p.set))]
  const likely = moving === 'picked' ? (oldNames.length === 1 ? suggestSet(targets, { name: oldNames[0] }) : undefined) : moving ? suggestSet(targets, moving) : undefined
  const move = async ({ name: to }: GearSet) => {
    if (!moving) return
    await createSnapshot(`Before moving ${words.pieces} to ${to}`)
    if (moving === 'picked') await movePieces(gameId, picked, to)
    else await mergeCustomSet(gameId, moving, to)
    setPicked([])
    setMoving(null)
    setTarget(null)
  }
  const removePicked = async () => {
    const n = buildsWith(picked).length
    if (!confirm(`Delete ${picked.length === 1 ? `this ${words.piece}` : `these ${countPieces(cfg, picked.length)}`}? ${n ? `The slots in ${n === 1 ? '1 build' : `${n} builds`} become empty. ` : ''}A restore point is made first.`)) return
    await createSnapshot(`Before deleting ${words.pieces}`)
    await removePieces(gameId, picked)
    setPicked([])
  }
  useEffect(() => dialog.current?.showModal(), [])

  const { error, notes } = draft ? checkSet(draft, [...real, ...sets.filter((s) => s.id !== draft.id)], cfg.numbered) : { notes: [] }
  const label = (slot: string) => cfg.slots.find((s) => s.id === slot)?.label ?? slot
  const close = () => dialog.current?.close()
  return (
    <dialog ref={dialog} className="custom-sets" onClose={onClose}>
      <form
        className="purchase-form"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!draft || error) return
          const set = tidySet(draft)
          await saveCustomSet(gameId, cfg.numbered ? withOneName(set, cfg.slots.map((s) => s.id)) : set)
          setDraft(null)
        }}
      >
        <div className="form-head">
          <h2>{deleting ? `Delete “${deleting.name}”?` : moving && target && !movingIds.length ? 'Merge this set?' : moving ? `Move ${countPieces(cfg, movingIds.length)}${target ? '?' : ' to…'}` : !draft ? 'Custom sets' : 'Edit set'}</h2>
          <button type="button" className="icon" onClick={close} aria-label="Close">
            ✕
          </button>
        </div>
        {moving && target && <ConfirmMove game={game} count={movingIds.length} from={oldNames.length || moving === 'picked' ? oldNames : [moving.name]} to={target} gone={moving === 'picked' ? undefined : [moving.name]} onMove={() => void move(target)} onCancel={() => setTarget(null)} />}
        {moving && !target && (
          <>
            {moving !== 'picked' && <p className="hint">All {words.pieces} of “{moving.name}” go to the set you pick, and “{moving.name}” is deleted.</p>}
            <PickSet game={game} sets={targets} likely={likely} onPick={setTarget} onCancel={() => setMoving(null)} />
          </>
        )}
        {deleting && saves && <DeleteSet cfg={cfg} count={idsOf(deleting).length} builds={buildsWith(idsOf(deleting))} onDelete={(withPieces) => void remove(deleting, withPieces)} onCancel={() => setDeleting(null)} />}
        {!draft && !deleting && !moving && (
          <>
            <p className="hint">For {words.piece} sets the app doesn't have yet. Sets that are in the game get added to the app by themselves, and it then asks whether to merge yours into them. Yours stay in this browser and in your backups.</p>
            {!sets.length && <p>None yet. When you add a build and click {words.aPiece} the app doesn't know, it offers to add its set.</p>}
            <ul className="set-list">
              {sets.map((s) => {
                const n = idsOf(s).length
                const now = suggestSet(real, s)
                return (
                  <li key={s.id}>
                    <PlaceholderIcon game={game} style={s.style} slot={cfg.slots[0].id} />
                    <span>
                      <b>{s.name}</b> {s.beta && <span className="beta-tag">Beta</span>}
                      <small className="muted">{`${cfg.numbered ? '' : `${Object.keys(s.pieces).length} of ${cfg.slots.length} pieces · `}${n ? `${n} saved ${n === 1 ? words.piece : words.pieces}` : 'not used yet'}`}</small>
                      {now && <small className="muted">{now.name === s.name ? 'The app has this set now.' : `Looks like “${now.name}”, which is in the app now.`}</small>}
                    </span>
                    <div className="set-buttons">
                      <button type="button" onClick={() => setDraft(s)}>
                        Edit
                      </button>
                      {now && (
                        <button
                          type="button"
                          onClick={() => {
                            setMoving(s)
                            setTarget(now)
                          }}
                        >
                          Merge…
                        </button>
                      )}
                      {n > 0 && !now && (
                        <button type="button" title={`Moves its ${words.pieces} to another set`} onClick={() => setMoving(s)}>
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
            {unknown.length > 0 && <UnknownArtifacts game={game} pieces={unknown} builds={saves?.builds ?? []} picked={picked} onPick={setPicked} onMove={() => setMoving('picked')} onDelete={() => void removePicked()} />}
          </>
        )}
        {draft && (
          <>
            <label>
              Set name
              <input value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
            </label>
            <StylePicker game={game} slot={cfg.slots[0].id} value={draft.style} onChange={(style) => setDraft({ ...draft, style })} />
            <p className="hint">{cfg.numbered ? 'Type the name exactly as the game shows it: that is how the app recognizes the set.' : 'Type the names exactly as the game shows them: that is how the app recognizes a piece. Empty ones are added by themselves when you click them in the game.'}</p>
            {!cfg.numbered && cfg.slots.map(({ id }) => (
              <label key={id}>
                {label(id)}
                <input value={draft.pieces[id] ?? ''} onChange={(e) => setDraft({ ...draft, pieces: { ...draft.pieces, [id]: e.target.value } })} />
              </label>
            ))}
            <label className="small-check">
              <input type="checkbox" checked={!!draft.beta} onChange={(e) => setDraft({ ...draft, beta: e.target.checked || undefined })} />
              Only for the beta: goes when you delete everything beta
            </label>
            {notes.map((n) => (
              <p key={n} className="hint warn">
                {n}
              </p>
            ))}
            <div className="recruit-actions">
              <button className="primary" disabled={!!error}>
                Save set
              </button>
              <button type="button" onClick={() => setDraft(null)}>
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
function DeleteSet({ cfg, count, builds, onDelete, onCancel }: { cfg: GearConfig; count: number; builds: string[]; onDelete: (withPieces: boolean) => void; onCancel: () => void }) {
  return (
    <>
      {count > 0 && (
        <>
          <p>
            {countPieces(cfg, count)} of this set {count === 1 ? 'is' : 'are'} in {builds.length === 1 ? 'a build' : `${builds.length} builds`}: {builds.slice(0, 5).join(', ')}{builds.length > 5 && ` and ${builds.length - 5} more`}.
          </p>
          <p className="hint">
            <b>Keep them:</b> the builds stay as they are. The {cfg.words.pieces} become “Unknown set” and can't be equipped until you put them in another set.
            <br />
            <b>Remove them:</b> their slots in those builds become empty. A restore point is made first.
          </p>
        </>
      )}
      <div className="recruit-actions">
        <button type="button" className={count ? 'primary' : 'danger'} onClick={() => onDelete(false)}>
          {count ? `Delete set, keep ${cfg.words.pieces}` : 'Delete'}
        </button>
        {count > 0 && (
          <button type="button" className="danger" onClick={() => onDelete(true)}>
            Delete set and {cfg.words.pieces}
          </button>
        )}
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </>
  )
}
