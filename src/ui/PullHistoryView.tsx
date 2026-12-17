import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  bannerType,
  copyNames,
  joinCopies,
  pullRows,
  pullVisible,
  rarityName,
  sortRuns,
  splitCopies,
  type Outcome,
  type PullFilters,
  type PullRow,
} from '../calc/pulls'
import { db } from '../db/db'
import { setGameSetting, useGameSettings } from '../db/settings'
import type { Banner, DupeOverride, Pull } from '../db/types'
import type { GameConfig, PullConfig } from '../games/types'
import { formatDate } from '../lib/dates'

interface Props {
  game: GameConfig
  cfg: PullConfig
}

/** "50/50", "75/25", "25/75" from the rate-up chance. */
function odds(rateUp: number): string {
  const p = Math.round(rateUp * 100)
  return `${p}/${100 - p}`
}

function outcomeText(o: Outcome, run: Banner, cfg: PullConfig): string {
  const t = bannerType(cfg, run.type)
  const o5050 = t?.rateUp != null ? odds(t.rateUp) : ''
  switch (o) {
    case 'win':
      return `Won ${o5050}`
    case 'guaranteed':
      return 'Guaranteed'
    case 'spark':
      return `${t?.spark ?? ''} spark`
    case 'lost':
      return `Lost ${o5050}`
    case 'lostLimited':
      return 'Lost to limited'
  }
}

export function PullHistoryView({ game, cfg }: Props) {
  const runs = useLiveQuery(() => db.banners.where('gameId').equals(game.id).toArray(), [game.id])
  const pulls = useLiveQuery(() => db.pulls.where('gameId').equals(game.id).toArray(), [game.id])
  const settings = useGameSettings(game.id)
  const saved = settings.pullFilters
  const [search, setSearch] = useState('')
  const [type, setType] = useState('')
  const [showHidden, setShowHidden] = useState(false)
  const [editing, setEditing] = useState<PullRow | null>(null)

  const filters: PullFilters = {
    minRarity: saved.minRarity ?? cfg.rarities[1] ?? cfg.rarities[0],
    hiddenNames: saved.hiddenNames,
    hidePastMax: saved.hidePastMax,
    search: '',
  }
  const saveFilters = (f: Partial<typeof saved>) => void setGameSetting(game.id, 'pullFilters', { ...saved, ...f })

  const copies = useMemo(() => copyNames(cfg, settings.pullCopies), [cfg, settings.pullCopies])
  const rows = useMemo(() => (runs && pulls ? pullRows(cfg, runs, pulls, copies) : []), [cfg, runs, pulls, copies])
  const byRun = useMemo(() => {
    const m = new Map<string, PullRow[]>()
    for (const r of rows) m.set(r.run.id, [...(m.get(r.run.id) ?? []), r])
    return m
  }, [rows])

  if (!runs || !pulls) return null
  if (runs.length === 0) {
    return (
      <div className="empty">
        <p className="lead">No pulls logged yet.</p>
        <p className="muted">Live logging while you pull is coming next. Pull history can be added from a file on the Backups page.</p>
      </div>
    )
  }

  const q = search.trim()
  const shownRuns = sortRuns(runs)
    .reverse()
    .filter((r) => !type || r.type === type)
  const sections = shownRuns
    .map((run) => {
      const all = byRun.get(run.id) ?? []
      const passes = all.map((r) => ({ r, ok: pullVisible(r, filters) }))
      const list = passes
        .filter((x) => x.ok || showHidden)
        .filter((x) => !q || pullVisible(x.r, { ...filters, minRarity: 0, hiddenNames: [], hidePastMax: false, search: q }))
        .map((x) => x.r)
      return { run, all, list, hidden: passes.filter((x) => !x.ok).length }
    })
    .filter((s) => !q || s.list.length > 0)
  const hiddenCount = sections.reduce((n, s) => n + s.hidden, 0)

  const jump = (id: string) => document.getElementById(`run-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' })

  return (
    <div className="pull-history">
      <div className="filters">
        <input placeholder="Search names, banners, C2…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={type} onChange={(e) => setType(e.target.value)}>
          <option value="">All banners</option>
          {cfg.bannerTypes.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <select value={filters.minRarity} onChange={(e) => saveFilters({ minRarity: Number(e.target.value) })} title="Lower rarities are hidden">
          {[...cfg.rarities].reverse().map((r, i) => (
            <option key={r} value={r}>
              {i === 0 ? 'All rarities' : `${rarityName(cfg, r)} and up`}
            </option>
          ))}
        </select>
        <label className="check">
          <input type="checkbox" checked={filters.hidePastMax} onChange={(e) => saveFilters({ hidePastMax: e.target.checked })} />
          Hide maxed dupes
        </label>
        <label className="check">
          <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
          Show hidden ({hiddenCount})
        </label>
        <select value="" onChange={(e) => e.target.value && jump(e.target.value)} className="jump">
          <option value="">Jump to banner…</option>
          {shownRuns.map((r) => (
            <option key={r.id} value={r.id}>
              {formatDate(r.startDate)} · {r.name}
            </option>
          ))}
        </select>
      </div>
      {filters.hiddenNames.length > 0 && (
        <p className="hint">
          Hidden by name:{' '}
          {filters.hiddenNames.map((n) => (
            <button key={n} className="chip-btn" title="Show it again" onClick={() => saveFilters({ hiddenNames: filters.hiddenNames.filter((x) => x !== n) })}>
              {n} ✕
            </button>
          ))}
        </p>
      )}
      {sections.length === 0 && <p className="muted">Nothing matches.</p>}
      {sections.map(({ run, all, list }) => (
        <RunSection key={run.id} run={run} all={all} list={list} cfg={cfg} hidden={(r) => !pullVisible(r, filters)} onEdit={setEditing} />
      ))}
      <PullEditor
        row={editing}
        cfg={cfg}
        hiddenNames={filters.hiddenNames}
        copies={copies}
        onTrackCopies={(name, on) => void setGameSetting(game.id, 'pullCopies', { ...settings.pullCopies, [name.toLowerCase()]: on })}
        onHide={(name, hide) =>
          saveFilters({ hiddenNames: hide ? [...filters.hiddenNames, name] : filters.hiddenNames.filter((x) => x.toLowerCase() !== name.toLowerCase()) })
        }
        onClose={() => setEditing(null)}
      />
    </div>
  )
}

function RunSection({
  run,
  all,
  list,
  cfg,
  hidden,
  onEdit,
}: {
  run: Banner
  all: PullRow[]
  list: PullRow[]
  cfg: PullConfig
  hidden: (r: PullRow) => boolean
  onEdit: (r: PullRow) => void
}) {
  const t = bannerType(cfg, run.type)
  const tops = all.filter((r) => r.top)
  return (
    <section className="run" id={`run-${run.id}`}>
      <header className="run-head">
        <div>
          <h2>{run.name}</h2>
          <div className="muted small">
            {t?.name ?? run.type} · {formatDate(run.startDate)}
            {run.featuredMinor.length > 0 && <> · with {run.featuredMinor.join(', ')}</>}
          </div>
        </div>
        <div className="run-stats">
          <span>
            <strong>{run.pulls}</strong> pulls
          </span>
          <span className="muted">
            started at {run.startPity} pity{run.startGuaranteed ? ', guaranteed' : ''}
          </span>
        </div>
      </header>
      {tops.length > 0 && (
        <div className="chips run-tops">
          {tops.map((r) => (
            <span key={r.pull.id} className={`chip outcome-${r.outcome ?? 'none'}`}>
              {r.pull.name}
              {r.pity != null && <> · {r.pity}</>}
              {r.outcome && <> · {outcomeText(r.outcome, run, cfg)}</>}
            </span>
          ))}
        </div>
      )}
      {list.length > 0 ? (
        <table className="data pulls-table">
          <tbody>
            {list.map((r) => (
              <tr key={r.pull.id} className={`clickable ${hidden(r) ? 'dim' : ''}`} onClick={() => onEdit(r)}>
                <td className="n pull-n">{r.pull.free ? 'free' : r.pull.n}</td>
                <td className={`pull-name rarity-${r.top ? 'top' : r.pull.rarity === cfg.rarities[1] ? 'mid' : 'low'} ${r.outcome ? `outcome-${r.outcome}` : ''}`}>
                  {r.pull.name}
                  {r.featuredMinor && <span className="rate-up" title="Featured on this banner"> ▲</span>}
                </td>
                <td className="pull-tag">
                  {r.dupe.copy && (
                    <span className="dupe copy" title={`Copy number ${r.dupe.copy}`}>
                      x{r.dupe.copy}
                    </span>
                  )}
                  {r.dupe.label && <span className={`dupe ${r.dupe.isNew ? 'new' : ''}`}>{r.dupe.label}</span>}
                </td>
                <td className="pull-outcome">
                  {r.top && r.pity != null && <span className="muted">{r.pity} pity</span>}
                  {r.outcome && <span className={`badge outcome-${r.outcome}`}>{outcomeText(r.outcome, run, cfg)}</span>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="hint">{all.length ? 'All pulls on this banner are hidden by the filters.' : 'No pulls logged.'}</p>
      )}
    </section>
  )
}

type DupeChoice = 'auto' | 'new' | 'level' | 'unknown'

interface EditorProps {
  cfg: PullConfig
  hiddenNames: string[]
  /** Lower-case names whose extra copies are tracked. */
  copies: Set<string>
  onTrackCopies: (name: string, on: boolean) => void
  onHide: (name: string, hide: boolean) => void
  onClose: () => void
}

function PullEditor({ row, ...props }: EditorProps & { row: PullRow | null }) {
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

function PullEditorBody({ row, cfg, hiddenNames, copies, onTrackCopies, onHide, onClose }: EditorProps & { row: PullRow }) {
  const p = row.pull
  const rule = cfg.kinds[p.kind].dupe
  const initial = p.dupe
  const [choice, setChoice] = useState<DupeChoice>(initial === undefined ? 'auto' : typeof initial === 'number' ? 'level' : initial)
  // The level pickers start at what the pull shows now (x7-R2), or the first level when unknown.
  const shown = typeof initial === 'number' ? initial : row.dupe.level
  const tracked = copies.has(p.name.toLowerCase())
  const start = shown != null ? splitCopies(rule, shown, tracked) : { copy: 1, level: rule.start }
  const [copy, setCopy] = useState(start.copy)
  const [level, setLevel] = useState(start.level)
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
    await db.pulls.put(next)
    onClose()
  }

  return (
    <div className="purchase-form pull-editor">
      <div className="form-head">
        <h2>{p.name}</h2>
        <button onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <p className="muted small">
        {rarityName(cfg, p.rarity)} {cfg.kinds[p.kind].name.toLowerCase()} · {row.run.name} · {p.free ? 'free pull' : `pull ${p.n}`}
      </p>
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
          Hide {p.name} from the list (it stays in the data)
        </label>
      )}
      <div className="actions">
        <button className="primary" onClick={() => void save()}>
          Save
        </button>
        <button onClick={onClose}>Cancel</button>
      </div>
    </div>
  )
}
