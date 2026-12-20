import { useEffect, useRef, useState } from 'react'
import { shownName } from '../calc/names'
import { bannerType } from '../calc/pulls'
import { db } from '../db/db'
import type { Banner } from '../db/types'
import type { PullConfig } from '../games/types'

// ---- Editing a banner run ----

export function RunEditor({
  run,
  cfg,
  count,
  onClose,
  onDeleted,
  onSaved,
}: {
  run: Banner | null
  cfg: PullConfig
  count: number
  onClose: () => void
  onDeleted: (id: string) => void
  onSaved: (id: string) => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (run) dialog.current?.showModal()
    else dialog.current?.close()
  }, [run])
  return (
    <dialog ref={dialog} onClose={onClose} onCancel={onClose}>
      {run && <RunEditorBody key={run.id} run={run} cfg={cfg} count={count} onClose={onClose} onDeleted={onDeleted} onSaved={onSaved} />}
    </dialog>
  )
}

function RunEditorBody({
  run,
  cfg,
  count,
  onClose,
  onDeleted,
  onSaved,
}: {
  run: Banner
  cfg: PullConfig
  count: number
  onClose: () => void
  onDeleted: (id: string) => void
  onSaved: (id: string) => void
}) {
  const t = bannerType(cfg, run.type)
  const [startDate, setStartDate] = useState(run.startDate)
  const [startPity, setStartPity] = useState(String(run.startPity))
  const [guaranteed, setGuaranteed] = useState(run.startGuaranteed)
  const [total, setTotal] = useState(String(run.pulls))
  const [note, setNote] = useState(run.note ?? '')
  const num = (s: string) => Math.max(0, Math.round(Number(s) || 0))

  async function save() {
    await db.banners.update(run.id, {
      startDate,
      startPity: num(startPity),
      startGuaranteed: guaranteed,
      pulls: num(total),
      note: note.trim() || undefined,
      updatedAt: new Date().toISOString(),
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
          Pulls on this banner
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
      <div className="actions">
        <button className="primary" onClick={() => void save()}>
          Save
        </button>
        <button onClick={onClose}>Cancel</button>
        <span className="spacer" />
        <button className="link subtle" onClick={() => void remove()}>
          Delete banner
        </button>
      </div>
    </div>
  )
}
