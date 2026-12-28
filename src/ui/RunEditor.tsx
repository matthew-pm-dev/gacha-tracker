import { useEffect, useRef, useState } from 'react'
import { shownName } from '../calc/names'
import { bannerType } from '../calc/pulls'
import { db } from '../db/db'
import type { Banner } from '../db/types'
import type { PullConfig } from '../games/types'

// ---- Editing a banner run ----

export function RunEditor({
  run,
  entries,
  cfg,
  count,
  onClose,
  onDeleted,
  onSaved,
  onMerge,
  onSplit,
}: {
  run: Banner | null
  /** Every entry for its banner, oldest first. */
  entries: Banner[]
  cfg: PullConfig
  count: number
  onClose: () => void
  onDeleted: (id: string) => void
  onSaved: (id: string) => void
  /** Show the banner as one entry, or in its parts again. */
  onMerge: () => void
  onSplit: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (run) dialog.current?.showModal()
    else dialog.current?.close()
  }, [run])
  return (
    <dialog ref={dialog} onClose={onClose} onCancel={onClose}>
      {run && <RunEditorBody key={run.id} run={run} entries={entries} cfg={cfg} count={count} onClose={onClose} onDeleted={onDeleted} onSaved={onSaved} onMerge={onMerge} onSplit={onSplit} />}
    </dialog>
  )
}

function RunEditorBody({
  run,
  entries,
  cfg,
  count,
  onClose,
  onDeleted,
  onSaved,
  onMerge,
  onSplit,
}: {
  run: Banner
  entries: Banner[]
  cfg: PullConfig
  count: number
  onClose: () => void
  onDeleted: (id: string) => void
  onSaved: (id: string) => void
  /** Show the banner as one entry, or in its parts again. */
  onMerge: () => void
  onSplit: () => void
}) {
  const t = bannerType(cfg, run.type)
  const [startDate, setStartDate] = useState(run.startDate)
  const [startPity, setStartPity] = useState(String(run.startPity))
  const [guaranteed, setGuaranteed] = useState(run.startGuaranteed)
  const [total, setTotal] = useState(String(run.pulls))
  const [note, setNote] = useState(run.note ?? '')
  const num = (s: string) => Math.max(0, Math.round(Number(s) || 0))

  async function save() {
    const updatedAt = new Date().toISOString()
    await db.transaction('rw', db.banners, async () => {
      // The banner's first day is the same for all its entries.
      if (startDate !== run.startDate) for (const e of entries) await db.banners.update(e.id, { startDate, updatedAt })
      await db.banners.update(run.id, {
        startDate,
        startPity: num(startPity),
        startGuaranteed: guaranteed,
        pulls: num(total),
        note: note.trim() || undefined,
        updatedAt,
      })
    })
    onClose()
    onSaved(run.id)
  }

  async function remove() {
    if (!confirm(`Delete ${shownName(cfg, run.name)} (${t?.name ?? run.type}) and its ${count} logged pull${count === 1 ? '' : 's'}? A backup or restore point can bring it back.`)) return
    await db.transaction('rw', db.banners, db.pulls, async () => {
      await db.pulls.where('bannerId').equals(run.id).delete()
      await db.banners.delete(run.id)
    })
    onDeleted(run.id)
    onClose()
  }

  return (
    <div className="purchase-form pull-editor">
      <div className="form-head">
        <h2>{shownName(cfg, run.name)}</h2>
        <button onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <p className="muted small">{t?.name ?? run.type}</p>
      <div className="row">
        <label>
          First day
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
        </label>
        <label>
          {entries.length > 1 ? 'Pulls in this part' : 'Pulls on this banner'}
          <input type="number" min={0} value={total} onChange={(e) => setTotal(e.target.value)} />
        </label>
      </div>
      <div className="row">
        <label>
          Pity carried in
          <input type="number" min={0} value={startPity} onChange={(e) => setStartPity(e.target.value)} />
        </label>
        {t?.guarantee && (
          <label className="check">
            <input type="checkbox" checked={guaranteed} onChange={(e) => setGuaranteed(e.target.checked)} />
            Started guaranteed
          </label>
        )}
      </div>
      <label>
        Note
        <input value={note} onChange={(e) => setNote(e.target.value)} />
      </label>
      {(entries.length > 1 || !!run.joined?.length) && (
        <div>
          <button
            onClick={() => {
              onClose()
              if (entries.length > 1) onMerge()
              else onSplit()
            }}
          >
            {entries.length > 1 ? 'Show as one entry' : `Show in ${run.joined!.length + 1} parts`}
          </button>
          <p className="hint">Only changes how it's listed: pity and results stay the same, and you can switch back.</p>
        </div>
      )}
      <div className="actions">
        <button className="primary" onClick={() => void save()}>
          Save
        </button>
        <button onClick={onClose}>Cancel</button>
        <span className="spacer" />
        <button className="link subtle" onClick={() => void remove()}>
          Delete {entries.length > 1 ? 'this part' : 'banner'}
        </button>
      </div>
    </div>
  )
}
