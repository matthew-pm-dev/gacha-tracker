import { useEffect, useRef, useState } from 'react'
import { kindInfo, levelLabel, rarityName } from '../calc/pulls'
import { MIN_FILLER_POOL, type FillerNeeds, type ItemInfo } from '../calc/session'
import type { Pull } from '../db/types'
import type { PullConfig, PullKind } from '../games/types'
import { pullClass } from './pullStyle'

/** "C6", "R5", "M6": what maxed is called for an item's kind. */
function maxLabel(cfg: PullConfig, i: ItemInfo): string {
  const rule = kindInfo(cfg, i.kind).dupe
  return levelLabel(rule, rule.max)
}

/** The "?" next to "Fill unlogged pulls": what it does, in a few words. */
export function FillerHelp({ cfg }: { cfg: PullConfig }) {
  const [open, setOpen] = useState(false)
  const mid = rarityName(cfg, cfg.rarities[1] ?? cfg.rarities[0])
  return (
    <span className="help-wrap">
      <button className="help-btn" aria-label="What is this?" aria-expanded={open} onClick={() => setOpen(!open)}>
        ?
      </button>
      {open && (
        <span className="help-pop" role="note" onClick={() => setOpen(false)}>
          Fills the pulls you didn't log with the lowest rarity, so every 10-pull looks complete. A {mid} is only made up where yours leave a gap the
          game wouldn't allow (at least one every 10 pulls), and only from units marked as maxed that the banner can give. Nothing is saved, and
          your pity and dupe counts don't change.
        </span>
      )}
    </span>
  )
}

interface Props {
  open: boolean
  cfg: PullConfig
  needs: FillerNeeds
  /** Every unit the filler could use. */
  units: ItemInfo[]
  /** Lower-case names the history proves maxed: always ticked. */
  proven: Set<string>
  /** Lower-case names the user confirmed earlier. */
  confirmed: string[]
  pulls: Pull[]
  /** The new full list of confirmed names (lower case). */
  onSave: (names: string[]) => void
  onClose: () => void
}

/** Asks which units are maxed, so the made-up pulls can use them. Earlier answers can be changed. */
export function FillerConfirm(props: Props) {
  const { open, onClose } = props
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (open) dialog.current?.showModal()
    else dialog.current?.close()
  }, [open])
  return (
    <dialog ref={dialog} onClose={onClose} onCancel={onClose} className="filler-confirm">
      {open && <Body {...props} />}
    </dialog>
  )
}

function Body({ cfg, needs, units, proven, confirmed, pulls, onSave, onClose }: Props) {
  const [ticked, setTicked] = useState<Set<string>>(() => new Set(confirmed))
  const key = (i: ItemInfo) => i.name.toLowerCase()
  const set = (items: ItemInfo[], on: boolean) => {
    const next = new Set(ticked)
    for (const i of items) {
      if (on) next.add(key(i))
      else next.delete(key(i))
    }
    setTicked(next)
  }
  const mid = rarityName(cfg, cfg.rarities[1] ?? cfg.rarities[0])
  // Units the user has pulled most first: the likeliest to be maxed.
  const count = new Map<string, number>()
  for (const p of pulls) count.set(p.name.toLowerCase(), (count.get(p.name.toLowerCase()) ?? 0) + 1)
  const sort = (list: ItemInfo[]) => [...list].sort((a, b) => (count.get(key(b)) ?? 0) - (count.get(key(a)) ?? 0) || a.name.localeCompare(b.name))
  const asked = new Set(needs.featured.map(key))
  const sections = [
    { title: 'Featured on these banners', hint: "Until confirmed, they're never made up.", items: sort(needs.featured) },
    ...(Object.keys(cfg.kinds) as PullKind[]).map((k) => ({
      title: `${kindInfo(cfg, k).name}s`,
      hint: '',
      items: sort(units.filter((i) => i.kind === k && !asked.has(key(i)))),
    })),
  ].filter((s) => s.items.length > 0)

  return (
    <div className="purchase-form">
      <div className="form-head">
        <h2>Which {mid}s are maxed?</h2>
        <button onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <p className="small">
        Made-up {mid}s only use units ticked here, so they never look like a copy that mattered. Ones marked “history” are maxed by your pull history; ones
        it has at a lower level aren't listed (if that level is wrong, fix its tag in the history).
        {needs.have != null && ` Only ${needs.have} of the random ones are known so far: at least ${MIN_FILLER_POOL} make a natural-looking mix.`}
      </p>
      {sections.map((s) => {
        const open = s.items.filter((i) => !proven.has(key(i)))
        const all = open.every((i) => ticked.has(key(i)))
        return (
          <section key={s.title}>
            <div className="confirm-head">
              <h3>{s.title}</h3>
              {open.length > 0 && (
                <button className="link subtle" onClick={() => set(open, !all)}>
                  {all ? 'Clear all' : 'Select all'}
                </button>
              )}
            </div>
            {s.hint && <p className="hint">{s.hint}</p>}
            <div className="confirm-grid">
              {s.items.map((i) => {
                const known = proven.has(key(i))
                return (
                  <label key={i.name} className="check">
                    <input type="checkbox" checked={known || ticked.has(key(i))} disabled={known} onChange={(e) => set([i], e.target.checked)} />
                    <span className={pullClass(cfg, i.rarity, i.kind, undefined)}>{i.name}</span>
                    <span className="muted small nowrap" title={known ? 'Maxed by your pull history' : undefined}>
                      {known ? 'history' : maxLabel(cfg, i)}
                    </span>
                  </label>
                )
              })}
            </div>
          </section>
        )
      })}
      <div className="actions confirm-actions">
        <button
          className="primary"
          onClick={() => {
            onSave([...ticked])
            onClose()
          }}
        >
          Save
        </button>
        <button onClick={onClose}>Cancel</button>
      </div>
    </div>
  )
}
