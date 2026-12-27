import { useEffect, useRef, useState } from 'react'
import { shownName } from '../calc/names'
import { bannerType, joinCopies, kindInfo, pullLabel, rarityName, splitCopies, type PullRow } from '../calc/pulls'
import { db } from '../db/db'
import type { DupeOverride, Pull } from '../db/types'
import type { PullConfig } from '../games/types'

// Dialog for one logged pull: its dupe tag, hiding its name, deleting it.

type DupeChoice = 'auto' | 'new' | 'level' | 'unknown'

interface EditorProps {
  cfg: PullConfig
  hiddenNames: string[]
  /** Lower-case names whose extra copies are tracked. */
  copies: Set<string>
  onTrackCopies: (name: string, on: boolean) => void
  onHide: (name: string, hide: boolean) => void
  onClose: () => void
  /** A pull was deleted from this run. */
  onDeleted: (runId: string) => void
}

export function PullEditor({ row, ...props }: EditorProps & { row: PullRow | null }) {
  const { onClose } = props
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (row) dialog.current?.showModal()
    else dialog.current?.close()
  }, [row])
  return (
    <dialog ref={dialog} onClose={onClose} onCancel={onClose}>
      {row && <PullEditorBody key={row.pull.id} row={row} {...props} />}
    </dialog>
  )
}

function PullEditorBody({ row, cfg, hiddenNames, copies, onTrackCopies, onHide, onClose, onDeleted }: EditorProps & { row: PullRow }) {
  const p = row.pull
  const label = pullLabel(cfg, row)
  const name = shownName(cfg, p.name)
  const rule = kindInfo(cfg, p.kind).dupe
  const initial = p.dupe
  const [choice, setChoice] = useState<DupeChoice>(initial === undefined ? 'auto' : typeof initial === 'number' ? 'level' : initial)
  // The level pickers start at what the pull shows now (x7-R2), or the first level when unknown.
  const shown = typeof initial === 'number' ? initial : row.dupe.level
  const tracked = copies.has(p.name.toLowerCase())
  const start = shown != null ? splitCopies(rule, shown, tracked) : { copy: 1, level: rule.start }
  const [copy, setCopy] = useState(start.copy)
  const [level, setLevel] = useState(start.level)
  const type = bannerType(cfg, row.run.type)
  const [cost, setCost] = useState(String(p.spark ?? ''))
  const [date, setDate] = useState(row.run.startDate)
  const isHidden = hiddenNames.some((n) => n.toLowerCase() === p.name.toLowerCase())
  const levels: number[] = []
  for (let l = rule.start; l <= rule.max + (tracked ? 0 : 1); l++) levels.push(l)

  async function save() {
    let dupe: DupeOverride | undefined
    if (choice === 'new') dupe = 'new'
    else if (choice === 'unknown') dupe = 'unknown'
    else if (choice === 'level') dupe = tracked ? joinCopies(rule, copy, level) : level
    const next: Pull = { ...p }
    if (dupe === undefined) delete next.dupe
    else next.dupe = dupe
    if (p.spark != null) next.spark = Math.max(0, Math.round(Number(cost) || 0))
    if (type?.outside && date) next.date = date
    await db.transaction('rw', db.banners, db.pulls, async () => {
      await db.pulls.put(next)
      if (type?.outside && date) await db.banners.update(p.bannerId, { startDate: date, updatedAt: new Date().toISOString() })
    })
    onClose()
  }

  async function remove() {
    if (!confirm(`Delete ${name} (${label}) from the log?`)) return
    await db.pulls.delete(p.id)
    onClose()
    onDeleted(p.bannerId)
  }

  return (
    <div className="purchase-form pull-editor">
      <div className="form-head">
        <h2>{name}</h2>
        <button onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <p className="muted small">
        {rarityName(cfg, p.rarity)} {kindInfo(cfg, p.kind).name.toLowerCase()} · {!type?.outside && `${shownName(cfg, row.run.name)} · `}{label}
        {!p.free && row.number !== p.n && ` (pull ${p.n} on this banner)`}
      </p>
      {p.spark != null && (
        <label>
          Spark cost
          <input type="number" min={0} value={cost} onChange={(e) => setCost(e.target.value)} />
        </label>
      )}
      {type?.outside && (
        <label>
          Date
          <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </label>
      )}
      <fieldset className="dupe-choice">
        <legend>Copies</legend>
        <label>
          <input type="radio" checked={choice === 'auto'} onChange={() => setChoice('auto')} />
          Work it out from history
          {choice === 'auto' && row.dupe.label ? ` (${row.dupe.copy ? `x${row.dupe.copy} ` : ''}${row.dupe.label})` : ''}
        </label>
        <label>
          <input type="radio" checked={choice === 'new'} onChange={() => setChoice('new')} />
          New (first copy)
        </label>
        <label className="level-choice">
          <input type="radio" checked={choice === 'level'} onChange={() => setChoice('level')} />
          Is now
          {tracked && (
            <select
              value={copy}
              onChange={(e) => {
                setCopy(Number(e.target.value))
                setChoice('level')
              }}
              title="Which copy, when you keep more than one"
            >
              {Array.from({ length: Math.max(8, start.copy + 2) }, (_, i) => i + 1).map((c) => (
                <option key={c} value={c}>
                  {c === 1 ? '1st copy' : `copy ${c}`}
                </option>
              ))}
            </select>
          )}
          <select
            value={level}
            onChange={(e) => {
              setLevel(Number(e.target.value))
              setChoice('level')
            }}
          >
            {levels.map((l) => (
              <option key={l} value={l}>
                {l > rule.max ? `${rule.prefix}${rule.max}+` : `${rule.prefix}${l}`}
              </option>
            ))}
          </select>
        </label>
        <label>
          <input type="radio" checked={choice === 'unknown'} onChange={() => setChoice('unknown')} />
          Not new, level unknown (no tag)
        </label>
        <p className="hint">Later copies count on from here.</p>
        <label className="check">
          <input type="checkbox" checked={tracked} onChange={(e) => onTrackCopies(p.name, e.target.checked)} />
          Keep counting copies past {rule.prefix}
          {rule.max} (for things you want several of)
        </label>
      </fieldset>
      {!row.top && (
        <label className="check">
          <input type="checkbox" checked={isHidden} onChange={(e) => onHide(p.name, e.target.checked)} />
          Hide {name} from the list (it stays in the data)
        </label>
      )}
      <div className="actions">
        <button className="primary" onClick={() => void save()}>
          Save
        </button>
        <button onClick={onClose}>Cancel</button>
        <span className="spacer" />
        <button className="link subtle" onClick={() => void remove()}>
          Delete {type?.outside ? 'entry' : p.spark != null ? 'purchase' : 'pull'}
        </button>
      </div>
    </div>
  )
}
