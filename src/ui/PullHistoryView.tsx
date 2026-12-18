import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  bannerType,
  copyNames,
  kindInfo,
  kindsOf,
  joinCopies,
  laterStartFixes,
  levelLabel,
  maxedNames,
  pullRows,
  pullVisible,
  rarityName,
  sortRuns,
  splitCopies,
  type Outcome,
  type PullFilters,
  type PullRow,
  type StartFix,
} from '../calc/pulls'
import { fillerNeeds, fillerPulls } from '../calc/session'
import { FillerConfirm, FillerHelp } from './FillerConfirm'
import { db } from '../db/db'
import { setGameSetting, useGameSettings } from '../db/settings'
import type { Banner, DupeOverride, Pull } from '../db/types'
import type { GameConfig, PullConfig, PullKind } from '../games/types'
import { formatDate } from '../lib/dates'
import { KindMark } from './KindMark'
import { BannerPicker, PullSessionPanel } from './PullSession'
import { PullStats } from './PullStats'
import { pullClass, rarityColor } from './pullStyle'
import { usePullData, useSession } from './pullSessionState'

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
  const [showHidden, setShowHidden] = useState(false)
  const [editing, setEditing] = useState<PullRow | null>(null)
  const [editingRun, setEditingRun] = useState<Banner | null>(null)
  const [picking, setPicking] = useState(false)
  const [fixes, setFixes] = useState<StartFix[]>([])
  const [confirming, setConfirming] = useState(false)
  const [session, setSession] = useSession(game.id)
  const data = usePullData(game.id)

  // Banner types flip with buttons; HI3 ('kinds' view) keeps one list with a checkbox per kind.
  const byKinds = cfg.view === 'kinds'
  const allKinds = Object.keys(cfg.kinds) as PullKind[]
  const type = byKinds ? '' : cfg.bannerTypes.some((t) => t.id === saved.tab) ? saved.tab! : cfg.bannerTypes[0].id
  const filters: PullFilters = {
    minRarity: saved.minRarity ?? cfg.rarities[1] ?? cfg.rarities[0],
    hiddenNames: saved.hiddenNames,
    hidePastMax: saved.hidePastMax,
    search: '',
    kinds: byKinds ? (saved.kinds ?? allKinds) : undefined,
  }
  const saveFilters = (f: Partial<typeof saved>) => void setGameSetting(game.id, 'pullFilters', { ...saved, ...f })

  const copies = useMemo(() => copyNames(cfg, settings.pullCopies), [cfg, settings.pullCopies])
  const rows = useMemo(() => (runs && pulls ? pullRows(cfg, runs, pulls, copies) : []), [cfg, runs, pulls, copies])
  const showFiller = !!saved.showFiller && !!data
  const maxed = useMemo(() => maxedNames(cfg, rows, copies, settings.pullMaxed), [cfg, rows, copies, settings.pullMaxed])
  const byRun = useMemo(() => {
    const m = new Map<string, PullRow[]>()
    for (const r of rows) m.set(r.run.id, [...(m.get(r.run.id) ?? []), r])
    if (showFiller && runs && pulls && data) {
      // Made-up pulls for the unlogged ones (display only), in pull order. Second-rarity ones
      // are maxed units, so they show as such ("C6+").
      for (const run of runs) {
        const fill = fillerPulls(cfg, data, run, pulls, maxed).map((p): PullRow => {
          const rule = kindInfo(cfg, p.kind).dupe
          const isMid = p.rarity === cfg.rarities[1]
          return {
            pull: p,
            run,
            top: false,
            pity: null,
            outcome: null,
            featuredMinor: run.featuredMinor.some((n) => n.toLowerCase() === p.name.toLowerCase()),
            dupe: { label: isMid ? levelLabel(rule, rule.max + 1) : null, copy: null, isNew: false, level: isMid ? rule.max + 1 : null, pastMax: isMid },
            filler: true,
          }
        })
        if (!fill.length) continue
        const list = [...(m.get(run.id) ?? []), ...fill]
        list.sort((a, b) => a.pull.n - b.pull.n || Number(a.pull.free ?? false) - Number(b.pull.free ?? false))
        m.set(run.id, list)
      }
    }
    return m
  }, [rows, showFiller, runs, pulls, data, cfg, maxed])

  // After a change to a banner run: if later runs of its pity group no longer start where it
  // ends, ask whether to update them (reads the saved data fresh, so it sees the change).
  const checkLater = async (runId: string) => {
    const [allRuns, allPulls] = await Promise.all([db.banners.where('gameId').equals(game.id).toArray(), db.pulls.where('gameId').equals(game.id).toArray()])
    setFixes(laterStartFixes(cfg, allRuns, allPulls, runId))
  }

  if (!runs || !pulls || data === undefined) return null
  const sessionRun = session ? runs.find((r) => r.id === session.runId) : undefined
  const startSession = (runId: string) => {
    setPicking(false)
    setSession({ runId, slots: [], added: 0, startedAt: new Date().toISOString() })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  const live =
    session && sessionRun ? (
      <PullSessionPanel
        game={game}
        cfg={cfg}
        data={data}
        run={sessionRun}
        pulls={pulls}
        rows={rows}
        session={session}
        setSession={setSession}
        onEdit={setEditing}
        onFinished={(id) => void checkLater(id)}
      />
    ) : picking || runs.length === 0 ? (
      <BannerPicker game={game} cfg={cfg} data={data} runs={runs} pulls={pulls} onStart={startSession} onCancel={runs.length ? () => setPicking(false) : undefined} />
    ) : null
  const editor = (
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
      onDeleted={(runId) => void checkLater(runId)}
    />
  )
  if (runs.length === 0) {
    return (
      <div className="pull-history">
        {live}
        <p className="muted">No pulls logged yet. Older pull history can be added from a file on the Backups page.</p>
        {editor}
      </div>
    )
  }

  const q = search.trim()
  const shownRuns = sortRuns(runs)
    .reverse()
    .filter((r) => !type || r.type === type)
  // Units the filler would like confirmed maxed, for the banners in view.
  const needs = fillerNeeds(cfg, data, shownRuns, pulls, maxed)
  const sections = shownRuns
    .map((run) => {
      const all = byRun.get(run.id) ?? []
      // Made-up pulls follow the filters too, and are simply left out when they don't pass.
      const passes = all.map((r) => ({ r, ok: pullVisible(r, filters) })).filter((x) => x.ok || !x.r.filler)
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
      {live}
      {!byKinds && (
        <div className="seg banner-tabs" role="tablist">
          {cfg.bannerTypes.map((t) => (
            <button key={t.id} role="tab" aria-selected={t.id === type} className={t.id === type ? 'active' : ''} onClick={() => saveFilters({ tab: t.id })}>
              {t.name}
              <span className="muted small"> {runs.filter((r) => r.type === t.id).length}</span>
            </button>
          ))}
        </div>
      )}
      <div className="filters">
        {!live && (
          <button className="primary" onClick={() => setPicking(true)}>
            Start pulling
          </button>
        )}
        <input placeholder="Search names, banners, C2…" value={search} onChange={(e) => setSearch(e.target.value)} />
        {byKinds &&
          allKinds.map((k) => (
            <label key={k} className="check">
              <input
                type="checkbox"
                checked={filters.kinds!.includes(k)}
                onChange={(e) => saveFilters({ kinds: e.target.checked ? [...filters.kinds!, k] : filters.kinds!.filter((x) => x !== k) })}
              />
              {kindInfo(cfg, k).name}
            </label>
          ))}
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
        {data && (
          <span className="check-help">
            <label className="check">
              <input
                type="checkbox"
                checked={!!saved.showFiller}
                onChange={(e) => {
                  saveFilters({ showFiller: e.target.checked })
                  if (e.target.checked && needs.count > 0) setConfirming(true)
                }}
              />
              Fill unlogged pulls
            </label>
            <FillerHelp cfg={cfg} />
            {saved.showFiller && needs.count > 0 && (
              <button className="link subtle" onClick={() => setConfirming(true)} title="Some units it would use aren't confirmed maxed">
                Confirm units ({needs.count})
              </button>
            )}
          </span>
        )}
        <select value="" onChange={(e) => e.target.value && jump(e.target.value)} className="jump">
          <option value="">Jump to banner…</option>
          {shownRuns.map((r) => (
            <option key={r.id} value={r.id}>
              {formatDate(r.startDate)} · {r.name}
            </option>
          ))}
        </select>
      </div>
      <PullStats cfg={cfg} runs={runs} rows={rows} />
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
        <RunSection
          key={run.id}
          run={run}
          all={all}
          list={list}
          cfg={cfg}
          hidden={(r) => !r.filler && !pullVisible(r, filters)}
          onEdit={setEditing}
          onEditRun={() => setEditingRun(run)}
          onLog={() => startSession(run.id)}
        />
      ))}
      {editor}
      <RunEditor
        run={editingRun}
        cfg={cfg}
        count={editingRun ? pulls.filter((p) => p.bannerId === editingRun.id).length : 0}
        onClose={() => setEditingRun(null)}
        onDeleted={(id) => session?.runId === id && setSession(null)}
        onSaved={(id) => void checkLater(id)}
      />
      <LaterFixes fixes={fixes} cfg={cfg} onClose={() => setFixes([])} />
      {data && (
        <FillerConfirm
          open={confirming}
          cfg={cfg}
          needs={needs}
          pulls={pulls}
          onSave={(names) => void setGameSetting(game.id, 'pullMaxed', [...new Set([...settings.pullMaxed, ...names.map((n) => n.toLowerCase())])])}
          onClose={() => setConfirming(false)}
        />
      )}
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
  onEditRun,
  onLog,
}: {
  run: Banner
  all: PullRow[]
  list: PullRow[]
  cfg: PullConfig
  hidden: (r: PullRow) => boolean
  onEdit: (r: PullRow) => void
  onEditRun: () => void
  onLog: () => void
}) {
  const t = bannerType(cfg, run.type)
  const tops = all.filter((r) => r.top)
  const logged = all.some((r) => !r.filler)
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
          <span className="run-actions">
            <button className="link subtle" onClick={onLog}>
              Log pulls
            </button>
            <button className="link subtle" onClick={onEditRun}>
              Edit
            </button>
          </span>
        </div>
      </header>
      {tops.length > 0 && (
        <div className="chips run-tops">
          {tops.map((r) => (
            <span key={r.pull.id} className={`chip rarity-${rarityColor(cfg, r.pull.rarity)} outcome-${r.outcome ?? 'none'}`}>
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
            {[...list].reverse().map((r) => (
              <tr
                key={r.pull.id}
                className={r.filler ? 'filler' : `clickable ${hidden(r) ? 'dim' : ''}`}
                onClick={r.filler ? undefined : () => onEdit(r)}
                title={r.filler ? 'Not logged: made up to fill the gap' : undefined}
              >
                <td className="n pull-n">{r.pull.free ? 'free' : r.pull.n}</td>
                <td className={`pull-name ${pullClass(cfg, r.pull.rarity, r.pull.kind, kindsOf(t))} ${r.outcome ? `outcome-${r.outcome}` : ''}`}>
                  {r.pull.name}
                  <KindMark kind={r.pull.kind} cfg={cfg} bannerKinds={kindsOf(t)} />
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
        <p className="hint">{logged ? 'All pulls on this banner are hidden by the filters.' : 'No pulls logged.'}</p>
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
  /** A pull was deleted from this run. */
  onDeleted: (runId: string) => void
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

function PullEditorBody({ row, cfg, hiddenNames, copies, onTrackCopies, onHide, onClose, onDeleted }: EditorProps & { row: PullRow }) {
  const p = row.pull
  const rule = kindInfo(cfg, p.kind).dupe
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

  async function remove() {
    if (!confirm(`Delete ${p.name} (${p.free ? 'free pull' : `pull ${p.n}`}) from the log?`)) return
    await db.pulls.delete(p.id)
    onClose()
    onDeleted(p.bannerId)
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
        {rarityName(cfg, p.rarity)} {kindInfo(cfg, p.kind).name.toLowerCase()} · {row.run.name} · {p.free ? 'free pull' : `pull ${p.n}`}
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
        <span className="spacer" />
        <button className="link subtle" onClick={() => void remove()}>
          Delete pull
        </button>
      </div>
    </div>
  )
}

// ---- Editing a banner run ----

function RunEditor({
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
    if (!confirm(`Delete ${run.name} (${t?.name ?? run.type}) and its ${count} logged pull${count === 1 ? '' : 's'}? A backup or restore point can bring it back.`)) return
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
        <h2>{run.name}</h2>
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

// ---- Later banners after a change ----

/** Asks whether later banners should start where the changed one now ends (they can be left as they are on purpose). */
function LaterFixes({ fixes, cfg, onClose }: { fixes: StartFix[]; cfg: PullConfig; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (fixes.length) dialog.current?.showModal()
    else dialog.current?.close()
  }, [fixes])

  async function apply() {
    const now = new Date().toISOString()
    await db.transaction('rw', db.banners, async () => {
      for (const f of fixes) await db.banners.update(f.run.id, { startPity: f.startPity, startGuaranteed: f.startGuaranteed, updatedAt: now })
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
          <table className="data">
            <tbody>
              {fixes.map((f) => (
                <tr key={f.run.id}>
                  <td className="muted">{formatDate(f.run.startDate)}</td>
                  <td>
                    {f.run.name} <span className="muted small">{bannerType(cfg, f.run.type)?.name}</span>
                  </td>
                  <td className="nowrap">
                    <span className="muted">{start(f.run.startPity, f.run.startGuaranteed)}</span> → <b>{start(f.startPity, f.startGuaranteed)}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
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
