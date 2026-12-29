import { useEffect, useRef, useState } from 'react'
import { suggestSet } from '../calc/customsets'
import type { GearPiece } from '../db/types'
import type { GearSet } from '../games/gear/types'
import { PlaceholderIcon, SetIcon, StatLine } from './GearPieces'
import type { GearGame } from './gearText'

const plural = (n: number) => (n === 1 ? '1 artifact' : `${n} artifacts`)

/** The artifacts left over from sets the player deleted, to pick some and delete them or put them in a set. `usedBy`: the builds that have one. */
export function UnknownArtifacts({ game, pieces, usedBy, picked, onPick, onMove, onDelete }: {
  game: GearGame
  pieces: GearPiece[]
  usedBy: (id: string) => string[]
  picked: string[]
  onPick: (ids: string[]) => void
  onMove: () => void
  onDelete: () => void
}) {
  const at = (p: GearPiece) => game.cfg.slots.findIndex((s) => s.id === p.slot)
  const groups = [...new Set(pieces.map((p) => p.set))].sort().map((set) => ({ set, pieces: pieces.filter((p) => p.set === set).sort((a, b) => at(a) - at(b)) }))
  const order = groups.flatMap((g) => g.pieces.map((p) => p.id))
  const last = useRef<string | null>(null)
  const on = new Set(picked)
  const change = (ids: string[], to: boolean) => onPick(order.filter((id) => (ids.includes(id) ? to : on.has(id))))
  return (
    <section className="unknown-artifacts">
      <h3>Artifacts of an unknown set</h3>
      <p className="hint">They're left over from sets you deleted, and can't be equipped. Put them in another set to use them again. If a set with the old name gets added to the app, they go there by themselves.</p>
      {groups.map((g) => {
        const likely = suggestSet(game.sets, { name: g.set })
        const ids = g.pieces.map((p) => p.id)
        const all = ids.every((id) => on.has(id))
        return (
          <fieldset key={g.set}>
            <legend>
              <label className="small-check">
                <input type="checkbox" checked={all} onChange={() => change(ids, !all)} />
                <span>
                  Was “{g.set}”{likely && `, looks like “${likely.name}”`}
                </span>
              </label>
            </legend>
            {g.pieces.map((p) => (
              <label key={p.id} className="unknown-artifact">
                <input
                  type="checkbox"
                  checked={on.has(p.id)}
                  onChange={(e) => {
                    // Shift+click: everything from the last one clicked, as in other lists. Not explained in the app.
                    const [a, b] = [order.indexOf(last.current ?? p.id), order.indexOf(p.id)]
                    const range = (e.nativeEvent as MouseEvent).shiftKey && a >= 0
                    change(range ? order.slice(Math.min(a, b), Math.max(a, b) + 1) : [p.id], e.target.checked)
                    last.current = p.id
                  }}
                />
                <PlaceholderIcon game={game} style="plain" slot={p.slot} />
                <span>
                  <StatLine game={game} piece={p} />
                  <small className="muted">{usedBy(p.id).join(', ')}</small>
                </span>
              </label>
            ))}
          </fieldset>
        )
      })}
      <div className="recruit-actions">
        <button type="button" className="primary" disabled={!picked.length} onClick={onMove}>
          Move to a set…
        </button>
        <button type="button" className="danger" disabled={!picked.length} onClick={onDelete}>
          Delete
        </button>
        <small className="muted why">{picked.length ? `${plural(picked.length)} selected` : 'Select some first'}</small>
      </div>
    </section>
  )
}

/** Picks the set to move artifacts to. `likely` comes first, then the player's own. */
export function PickSet({ game, sets, likely, onPick, onCancel }: { game: GearGame; sets: GearSet[]; likely?: GearSet; onPick: (set: string) => void; onCancel: () => void }) {
  const [text, setText] = useState('')
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // On a phone, the keyboard would cover the list.
    if (matchMedia('(pointer: fine)').matches) box.current?.focus()
  }, [])
  const rank = (s: GearSet) => (s === likely ? 0 : s.style ? 1 : 2)
  const wanted = text.trim().toLowerCase()
  const shown = sets.filter((s) => [s.name, ...Object.values(s.pieces)].some((n) => n.toLowerCase().includes(wanted))).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'en'))
  return (
    <>
      <input
        ref={box}
        type="search"
        value={text}
        placeholder="Search by set or artifact"
        aria-label="Search by set or artifact"
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          // Enter picks the only one left.
          if (e.key !== 'Enter') return
          e.preventDefault()
          if (shown.length === 1) onPick(shown[0].name)
        }}
      />
      <div className="pick-set">
        {shown.map((s) => (
          <button key={s.name} type="button" onClick={() => onPick(s.name)}>
            <SetIcon game={game} set={s.name} />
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
