import { useEffect, useRef, useState } from 'react'
import { newestSets, suggestSet, type Released } from '../calc/customsets'
import { ownersOf } from '../calc/loadouts'
import type { GearPiece, Loadout } from '../db/types'
import type { GearSet } from '../games/gear/types'
import { ArtifactRow } from './ArtifactRow'
import { SetIcon } from './GearPieces'
import { capital, countPieces, isKnown, setName, type GearGame } from './gearText'
import { usePicking } from './usePicking'

const SHOWN = 3

/** The characters whose builds have an artifact, each one a way to only see theirs. More than a few are folded up. */
function Owners({ names, onOnly }: { names: string[]; onOnly: (name: string) => void }) {
  const [all, setAll] = useState(false)
  const folds = names.length > SHOWN + 1
  return (
    <>
      {(all || !folds ? names : names.slice(0, SHOWN)).map((name) => (
        <button key={name} type="button" className="link" title={`Only show ${name}'s`} onClick={() => onOnly(name)}>
          {name}
        </button>
      ))}
      {folds && (
        <button type="button" className="link more" aria-expanded={all} onClick={() => setAll(!all)}>
          {all ? 'Show fewer' : `+${names.length - SHOWN} more`}
        </button>
      )}
    </>
  )
}

/** The artifacts left over from sets the player deleted, by the set they had, to pick some and delete them or put them in a set. */
export function UnknownArtifacts({ game, pieces, builds, picked, onPick, onMove, onDelete }: {
  game: GearGame
  pieces: GearPiece[]
  builds: Loadout[]
  picked: string[]
  onPick: (ids: string[]) => void
  onMove: () => void
  onDelete: () => void
}) {
  const [only, setOnly] = useState<string | null>(null)
  const owners = new Map(pieces.map((p) => [p.id, ownersOf(builds, p.id)]))
  const has = (p: GearPiece, name: string) => owners.get(p.id)!.some((o) => o.owner === name)
  // Back to all once theirs are gone.
  const owner = only !== null && pieces.some((p) => has(p, only)) ? only : null
  const shown = owner === null ? pieces : pieces.filter((p) => has(p, owner))
  const at = (p: GearPiece) => game.cfg.slots.findIndex((s) => s.id === p.slot)
  const groups = [...new Set(shown.map((p) => p.set))].sort().map((set) => ({ set, pieces: shown.filter((p) => p.set === set).sort((a, b) => at(a) - at(b)) }))
  const order = groups.flatMap((g) => g.pieces.map((p) => p.id))
  const picking = usePicking(order, picked, onPick)
  const filter = (name: string) => {
    setOnly(name)
    // Nothing that's out of sight stays picked: it would be moved or deleted too.
    onPick(picked.filter((id) => pieces.some((p) => p.id === id && has(p, name))))
  }
  return (
    <section className="unknown-artifacts">
      <h3>{capital(game.cfg.words.pieces)} of an unknown set</h3>
      <p className="hint">They're left over from sets you deleted, and can't be equipped. Click the ones to put in another set or delete. If a set with the old name gets added to the app, they belong to that one.</p>
      {owner !== null && (
        <p className="only-owner">
          <span>
            Only <b>{owner}</b>'s
          </span>
          <button type="button" onClick={() => setOnly(null)}>
            Show all
          </button>
        </p>
      )}
      {groups.map((g) => {
        const likely = suggestSet(game.sets, { name: g.set })
        const ids = g.pieces.map((p) => p.id)
        const all = ids.every(picking.has)
        return (
          <div key={g.set} className="unknown-group" role="group" aria-label={g.set}>
            <div className="group-head">
              <span>
                Was “{g.set}”{likely && `, looks like “${likely.name}”`}
              </span>
              <button type="button" className="link" onClick={() => picking.change(ids, !all)}>
                {all ? 'Select none' : 'Select all'}
              </button>
            </div>
            {g.pieces.map((p) => {
              const who = owners.get(p.id)!
              const theirs = who.find((o) => o.owner === owner)
              const others = who.filter((o) => o !== theirs).map((o) => o.owner)
              return (
                <ArtifactRow key={p.id} game={game} piece={p} picking={picking}>
                  {theirs && <span>In {theirs.builds.join(', ')}</span>}
                  {theirs && others.length > 0 && <span>Also:</span>}
                  <Owners names={others} onOnly={filter} />
                </ArtifactRow>
              )
            })}
          </div>
        )
      })}
      <div className="recruit-actions">
        <button type="button" className="primary" disabled={!picked.length} onClick={onMove}>
          Move to a set…
        </button>
        <button type="button" className="danger" disabled={!picked.length} onClick={onDelete}>
          Delete
        </button>
        <small className="muted why">{picked.length ? `${countPieces(game.cfg, picked.length)} selected` : 'Select some first'}</small>
      </div>
    </section>
  )
}

/** Picks the set to move artifacts to. `likely` comes first, then the player's own, then the newest. */
export function PickSet({ game, sets, likely, onPick, onCancel }: { game: GearGame; sets: GearSet[]; likely?: GearSet; onPick: (set: GearSet) => void; onCancel: () => void }) {
  const [text, setText] = useState('')
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // On a phone, the keyboard would cover the list.
    if (matchMedia('(pointer: fine)').matches) box.current?.focus()
  }, [])
  const sorted = [...(likely ? [likely] : []), ...newestSets(sets).filter((s) => s !== likely)]
  const wanted = text.trim().toLowerCase()
  const shown = sorted.filter((s) => [s.name, ...Object.values(s.pieces)].some((n) => n.toLowerCase().includes(wanted)))
  return (
    <>
      <input
        ref={box}
        type="search"
        value={text}
        placeholder={`Search by set or ${game.cfg.words.piece}`}
        aria-label={`Search by set or ${game.cfg.words.piece}`}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // Enter picks the only one left.
          if (e.key !== 'Enter') return
          e.preventDefault()
          if (shown.length === 1) onPick(shown[0])
        }}
      />
      <div className="pick-set">
        {shown.map((s) => (
          <button key={`${s.style} ${s.name}`} type="button" onClick={() => onPick(s)}>
            <SetIcon game={{ ...game, sets: [s] }} set={s.name} />
            <span>
              {s.name}
              {(s === likely || s.style) && <small className="muted">{[s === likely && 'Suggested', s.style && 'Your own'].filter(Boolean).join(' · ')}</small>}
            </span>
          </button>
        ))}
        {!shown.length && <p className="hint">No set matches.</p>}
      </div>
      <div className="recruit-actions">
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </div>
    </>
  )
}

/** Asks before moving artifacts: from which sets, and to which. `from`: the names they have now, or had. `gone`: sets of the player's that this deletes. */
export function ConfirmMove({ game, count, from, to, gone = [], out, onMove, onCancel }: {
  game: GearGame
  count: number
  from: string[]
  to: GearSet
  gone?: string[]
  /** The app itself asks, because the set is out. */
  out?: boolean
  onMove: () => void
  onCancel: () => void
}) {
  return (
    <>
      <div className="confirm-move">
        <div>
          {from.map((set) => (
            <span key={set}>
              <SetIcon game={game} set={set} />
              <span>
                <b>{setName(game, set)}</b>
                {!isKnown(game, set) && <small className="muted">was “{set}”</small>}
              </span>
            </span>
          ))}
        </div>
        <span aria-label="to">→</span>
        <div>
          <span>
            {/* The player's own can have the same name. */}
            <SetIcon game={{ ...game, sets: [to] }} set={to.name} />
            <b>{to.name}</b>
          </span>
        </div>
      </div>
      <p className="hint">
        {gone.length > 0 && `Your own ${gone.map((g) => `“${g}”`).join(' and ')} ${gone.length === 1 ? 'is' : 'are'} deleted afterwards. `}
        {count > 0 && `The builds with the ${count === 1 ? game.cfg.words.piece : countPieces(game.cfg, count)} stay as they are. `}A restore point is made first.
      </p>
      <div className="recruit-actions">
        <button type="button" className="primary" autoFocus={!out} onClick={onMove}>
          {out || !count ? 'Merge' : `Move ${countPieces(game.cfg, count)}`}
        </button>
        <button type="button" onClick={onCancel}>
          {out ? 'Not now' : 'Pick another set'}
        </button>
      </div>
    </>
  )
}

/** Says that sets are out which the player has as their own, and asks whether to merge. One after the other. `beta`: how many of the artifacts are from the beta. Those don't exist in the live game, so deleting them comes first. */
export function MergeReleased({ game, released, count, beta, onMerge, onDelete, onLater }: { game: GearGame; released: Released; count: number; beta: number; onMerge: () => Promise<void>; onDelete: () => Promise<void>; onLater: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const [merging, setMerging] = useState(false)
  const { to, own, from } = released
  return (
    <dialog ref={dialog} className="custom-sets" onCancel={onLater}>
      <div className="purchase-form">
        <div className="form-head">
          <h2>“{to.name}” is out</h2>
          <button type="button" className="icon" onClick={onLater} aria-label="Close">
            ✕
          </button>
        </div>
        {beta > 0 && !merging && (
          <>
            <p>
              The app has this set now, and you have {countPieces(game.cfg, beta)} of it from the beta. {beta === 1 ? "It doesn't" : "They don't"} carry over to the live game, so you probably want to delete {beta === 1 ? 'it' : 'them'}.
            </p>
            <p className="hint">
              Beta builds with nothing left are deleted too.{own.length > 0 && ` Your own ${own.map((s) => `“${s.name}”`).join(' and ')} ${own.length === 1 ? 'goes' : 'go'} either way.`}
              {count > beta && ` The ${countPieces(game.cfg, count - beta)} that ${count - beta === 1 ? "isn't" : "aren't"} beta ${count - beta === 1 ? 'goes' : 'go'} into the real set.`} A restore point is made first.
            </p>
            <div className="recruit-actions">
              <button type="button" className="danger" onClick={() => void onDelete()}>
                Delete {countPieces(game.cfg, beta)}
              </button>
              <button type="button" onClick={() => setMerging(true)}>
                Merge instead…
              </button>
              <button type="button" onClick={onLater}>
                Not now
              </button>
            </div>
          </>
        )}
        {(!beta || merging) && (
          <>
            <p>The app has this set now. {own.length ? 'Merge yours into it?' : `Put your ${game.cfg.words.pieces} in it?`}</p>
            <ConfirmMove game={game} count={count} from={from} to={to} gone={own.map((s) => s.name)} out onMove={() => void onMerge()} onCancel={onLater} />
          </>
        )}
      </div>
    </dialog>
  )
}
