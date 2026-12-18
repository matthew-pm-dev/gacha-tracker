import { useEffect, useRef, useState } from 'react'
import { kindInfo, levelLabel, rarityName } from '../calc/pulls'
import { MIN_FILLER_POOL, type FillerNeeds, type ItemInfo } from '../calc/session'
import type { Pull } from '../db/types'
import type { PullConfig } from '../games/types'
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
          Fills the pulls you didn't log with random ones that follow the banner's rules, so every 10-pull looks complete. {mid}s turn up as often as
          they would in the game (at least one every 10 pulls), using ones you already have maxed, since those are the ones people usually don't
          log. Nothing is saved, and your pity and dupe counts don't change.
        </span>
      )}
    </span>
  )
}

/**
 * Asks which units are already maxed, so the made-up pulls can use them: featured units on the
 * banners being filled, and more units when too few are known for a random-looking mix.
 */
export function FillerConfirm({
  open,
  cfg,
  needs,
  pulls,
  onSave,
  onClose,
}: {
  open: boolean
  cfg: PullConfig
  needs: FillerNeeds
  pulls: Pull[]
  onSave: (names: string[]) => void
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (open && needs.count > 0) dialog.current?.showModal()
    else dialog.current?.close()
  }, [open, needs.count])
  return (
    <dialog ref={dialog} onClose={onClose} onCancel={onClose} className="filler-confirm">
      {open && needs.count > 0 && <Body cfg={cfg} needs={needs} pulls={pulls} onSave={onSave} onClose={onClose} />}
    </dialog>
  )
}

function Body({ cfg, needs, pulls, onSave, onClose }: { cfg: PullConfig; needs: FillerNeeds; pulls: Pull[]; onSave: (names: string[]) => void; onClose: () => void }) {
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const toggle = (name: string, on: boolean) => {
    const next = new Set(ticked)
    if (on) next.add(name)
    else next.delete(name)
    setTicked(next)
  }
  const mid = rarityName(cfg, cfg.rarities[1] ?? cfg.rarities[0])
  // Units the user has pulled most first: the likeliest to be maxed.
  const count = new Map<string, number>()
  for (const p of pulls) count.set(p.name.toLowerCase(), (count.get(p.name.toLowerCase()) ?? 0) + 1)
  const candidates = [...needs.candidates].sort((a, b) => (count.get(b.name.toLowerCase()) ?? 0) - (count.get(a.name.toLowerCase()) ?? 0) || a.name.localeCompare(b.name))
  const box = (i: ItemInfo) => (
    <label key={i.name} className="check">
      <input type="checkbox" checked={ticked.has(i.name)} onChange={(e) => toggle(i.name, e.target.checked)} />
      <span className={pullClass(cfg, i.rarity, i.kind, undefined)}>{i.name}</span>
      <span className="muted small">{maxLabel(cfg, i)}</span>
    </label>
  )
  return (
    <div className="purchase-form">
      <div className="form-head">
        <h2>Which of these are maxed?</h2>
        <button onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <p className="small">
        The made-up {mid}s only use units you already have maxed, so they never look like a copy that mattered. Tick the ones that are; you can
        change this later from the same button.
      </p>
      {needs.featured.length > 0 && (
        <>
          <h3>Featured on these banners</h3>
          <p className="hint">Until confirmed, they're left out, so these banners show fewer featured {mid}s than the game would give.</p>
          <div className="confirm-grid">{needs.featured.map(box)}</div>
        </>
      )}
      {needs.have != null && candidates.length > 0 && (
        <>
          <h3>More units to mix in</h3>
          <p className="hint">
            {needs.have} known maxed: at least {MIN_FILLER_POOL} make a random-looking mix. The ones you've pulled most are first.
          </p>
          <div className="confirm-grid scroll">{candidates.map(box)}</div>
        </>
      )}
      <div className="actions">
        <button
          className="primary"
          disabled={ticked.size === 0}
          onClick={() => {
            onSave([...ticked])
            onClose()
          }}
        >
          Save ({ticked.size})
        </button>
        <button onClick={onClose}>Fill with what's known</button>
      </div>
    </div>
  )
}
