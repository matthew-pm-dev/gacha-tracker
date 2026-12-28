import { useEffect, useRef } from 'react'
import { shownName } from '../calc/names'
import { bannerType, withStart, type StartFix } from '../calc/pulls'
import { db } from '../db/db'
import type { PullConfig } from '../games/types'
import { formatDate } from '../lib/dates'

// ---- Later banners after a change ----

/** Asks whether later banners should start where the changed one now ends (they can be left as they are on purpose). */
export function LaterFixes({ fixes, cfg, onClose }: { fixes: StartFix[]; cfg: PullConfig; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (fixes.length) dialog.current?.showModal()
    else dialog.current?.close()
  }, [fixes])

  async function apply() {
    const now = new Date().toISOString()
    await db.transaction('rw', db.banners, async () => {
      for (const f of fixes) {
        const run = await db.banners.get(f.run.id) // a merged one can have several parts to change
        if (run) await db.banners.put({ ...withStart(run, f.part, f.startPity, f.startGuaranteed), updatedAt: now })
      }
    })
    onClose()
  }

  const start = (pity: number, g: boolean) => `${pity} pity${g ? ', guaranteed' : ''}`
  return (
    <dialog ref={dialog} onClose={onClose} onCancel={onClose}>
      {fixes.length > 0 && (
        <div className="purchase-form">
          <div className="form-head">
            <h2>Update later banners?</h2>
            <button onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
          <p>
            That banner now ends at a different pity, so {fixes.length === 1 ? 'this later banner no longer starts' : `these ${fixes.length} later banners no longer start`}{' '}
            where it left off. Update them to match? Pity and 50/50 results on them follow.
          </p>
          <div className="wide">
            <table className="data">
              <tbody>
                {fixes.map((f) => (
                  <tr key={`${f.run.id}|${f.part}`}>
                    <td className="muted">{formatDate(f.run.startDate)}</td>
                    <td>
                      {shownName(cfg, f.run.name)} <span className="muted small">{bannerType(cfg, f.run.type)?.name}</span>
                    </td>
                    <td className="nowrap">
                      <span className="muted">{start(f.was.pity, f.was.guaranteed)}</span> → <b>{start(f.startPity, f.startGuaranteed)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="actions">
            <button className="primary" onClick={() => void apply()}>
              Update them
            </button>
            <button onClick={onClose}>Leave them as they are</button>
          </div>
        </div>
      )}
    </dialog>
  )
}
