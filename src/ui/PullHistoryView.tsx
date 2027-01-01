import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useEffectEvent, useMemo, useState } from 'react'
import {
  bannerType,
  copyNames,
  entriesOf,
  firstDay,
  inPulledOrder,
  kindInfo,
  kindsOf,
  knownLevels,
  impossiblePity,
  isClaim,
  pullNumber,
  pullsBefore,
  laterStartFixes,
  levelLabel,
  maxedNames,
  pullRows,
  pullVisible,
  rarityName,
  type Outcome,
  type PullFilters,
  type PullRow,
  type StartFix,
} from '../calc/pulls'
import { toJoin } from '../calc/entries'
import { keepPicked, openingPick, shownIds } from '../calc/shown'
import { builtInBanner, fillerNeeds, fillerPulls, hasOpened, isOver, maxedChoices, withEnds } from '../calc/session'
import { ownersText, shownName } from '../calc/names'
import { FillerConfirm, FillerHelp } from './FillerConfirm'
import { db } from '../db/db'
import { dropEmptyRun, mergeRuns, splitRun } from '../db/runs'
import { setGameSetting, useGameSettings, useGlobalSetting } from '../db/settings'
import type { Banner } from '../db/types'
import type { GameConfig, PullConfig, PullKind } from '../games/types'
import { formatDate, todayISO } from '../lib/dates'
import { KindMark } from './KindMark'
import { LaterFixes } from './LaterFixes'
import { MergeNotice } from './MergeNotice'
import { PullEditor } from './PullEditor'
import { BannerPicker, PullSessionPanel } from './PullSession'
import { PullStats } from './PullStats'
import { pullClass, rarityColor } from './pullStyle'
import { startRun, usePullData, useSession } from './pullSessionState'
import { RunEditor } from './RunEditor'
import { ShownPicker } from './ShownPicker'
import { UndoBar } from './UndoBar'

interface Props {
  game: GameConfig
  cfg: PullConfig
}

/** "50/50", "75/25", "25/75" from the rate-up chance. */
function odds(rateUp: number): string {
  const p = Math.round(rateUp * 100)
  return `${p}/${100 - p}`
}

/** The tag for how a pull went, if it gets one. */
function outcomeTag(row: PullRow, cfg: PullConfig): string | null {
  if (row.pull.spark != null) return `Spark ${row.pull.spark}`
  if (isClaim(cfg, row.pull, row.run)) return `Given at ${bannerType(cfg, row.run.type)?.claim}`
  return row.outcome ? outcomeText(row.outcome, row.run, cfg) : null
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
  const askToMerge = useGlobalSetting('askToMerge')
  const saved = settings.pullFilters
  const [search, setSearch] = useState('')
  const [showHidden, setShowHidden] = useState(false)
  const [editing, setEditing] = useState<PullRow | null>(null)
  const [editingRun, setEditingRun] = useState<Banner | null>(null)
  const [fixes, setFixes] = useState<StartFix[]>([])
  const [confirming, setConfirming] = useState(false)
  const [session, setSession] = useSession(game.id)
  const data = usePullData(game.id)

  // Which banner types are listed (HI3, 'kinds' view: which kinds): one, several or all (an empty list).
  // The page opens on all of them with multi-select off, so one click narrows it down. Coming back soon
  // (or reloading) keeps the last selection: the time counts from leaving.
  const keepKey = `pull-shown-${game.id}`
  const [picked, setPicked] = useState(() => openingPick(sessionStorage.getItem(keepKey), Date.now()))
  useEffect(() => {
    const keep = () => sessionStorage.setItem(keepKey, keepPicked(picked, Date.now()))
    window.addEventListener('pagehide', keep)
    return () => {
      window.removeEventListener('pagehide', keep)
      keep()
    }
  }, [keepKey, picked])
  const byKinds = cfg.view === 'kinds'
  const allKinds = Object.keys(cfg.kinds) as PullKind[]
  const tabs = cfg.tabs ?? cfg.bannerTypes.filter((t) => !t.sideline || runs?.some((r) => r.type === t.id)).map((t) => ({ id: t.id, name: t.name, types: [t.id] }))
  const shownTabs = shownIds(tabs.map((t) => t.id), picked.ids)
  const shownTypes = new Set(tabs.filter((t) => shownTabs.includes(t.id)).flatMap((t) => t.types))
  const filters: PullFilters = {
    minRarity: saved.minRarity ?? cfg.rarities[1] ?? cfg.rarities[0],
    hiddenNames: saved.hiddenNames,
    hidePastMax: saved.hidePastMax,
    search: '',
    shown: (n) => shownName(cfg, n),
    kinds: byKinds ? shownIds(allKinds, picked.ids) : undefined,
  }
  const saveFilters = (f: Partial<typeof saved>) => void setGameSetting(game.id, 'pullFilters', { ...saved, ...f })

  const copies = useMemo(() => copyNames(cfg, settings.pullCopies), [cfg, settings.pullCopies])
  const rows = useMemo(() => (runs && pulls ? pullRows(cfg, runs, pulls, copies) : []), [cfg, runs, pulls, copies])
  // Nothing to fill with where the game has no filler list (HI3 logs only what matters).
  const canFill = !!data && Object.keys(data.filler).length > 0
  const showFiller = !!saved.showFiller && canFill
  const maxed = useMemo(() => maxedNames(cfg, rows, copies, settings.pullMaxed), [cfg, rows, copies, settings.pullMaxed])
  // For the maxed-units dialog: the ones the history alone proves maxed, the ones there's nothing to
  // ask about (the history knows a lower level, or copies are tracked), and every other unit the
  // filler could use. The user's own ticks win over the history: logs can be missing copies.
  const proven = useMemo(() => maxedNames(cfg, rows, copies), [cfg, rows, copies])
  const settled = useMemo(() => {
    const below = [...knownLevels(rows).keys()].filter((n) => !proven.has(n) && !settings.pullMaxed.includes(n))
    return new Set([...copies, ...below])
  }, [rows, proven, copies, settings.pullMaxed])
  const units = useMemo(() => (data && runs ? maxedChoices(cfg, data, runs, settled) : []), [cfg, data, runs, settled])
  const knownCount = units.filter((i) => maxed.has(i.name.toLowerCase())).length
  const reviewMaxed = () => {
    setConfirming(true)
    if (!settings.pullMaxedAsked) void setGameSetting(game.id, 'pullMaxedAsked', true)
  }
  const byRun = useMemo(() => {
    const m = new Map<string, PullRow[]>()
    for (const r of rows) m.set(r.run.id, [...(m.get(r.run.id) ?? []), r])
    if (showFiller && runs && pulls && data) {
      // Made-up pulls for the unlogged ones (display only), in pull order. Second-rarity ones
      // are maxed units, so they show as such ("C6+").
      for (const run of runs) {
        const fill = fillerPulls(cfg, data, run, pulls, maxed, pullsBefore(cfg, runs, run)).map((p): PullRow => {
          const rule = kindInfo(cfg, p.kind).dupe
          const isMid = p.rarity === cfg.rarities[1]
          return {
            pull: p,
            run,
            number: pullNumber(cfg, run, m.get(run.id) ?? [], p.n, runs),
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

  // Showing a banner as one entry, or in parts again. An open session follows the entry its pulls are in now.
  const [shownAsOne, setShownAsOne] = useState<{ id: string; name: string } | null>(null)
  // Entries highlighted while pointing at the button that would make them one.
  const [pointed, setPointed] = useState<string[]>([])
  const point = (entries: Banner[]) => setPointed(entries.map((e) => e.id))
  const follow = (from: string[], to: string) => {
    if (session && from.includes(session.runId)) setSession({ ...session, runId: to, draft: undefined, slots: [], added: 0 })
  }
  const merge = async (entries: Banner[], quiet = false) => {
    const ids = entries.map((e) => e.id)
    setPointed([]) // the button goes away, so the pointer never leaves it
    if (!(await mergeRuns(ids, quiet))) return
    follow(ids, ids[0])
    if (!quiet) setShownAsOne({ id: ids[0], name: shownName(cfg, entries[0].name) })
  }
  const split = async (id: string) => {
    setShownAsOne(null)
    const ids = await splitRun(id)
    if (ids.length) follow([id], ids.at(-1)!)
  }
  // Pulled on again after that: the new entry joins once its session is over, so it stays one.
  const pulling = session && !session.done ? session.runId : null
  const joining = runs ? toJoin(cfg, runs).find((l) => !l.some((e) => e.id === pulling)) : undefined
  const join = useEffectEvent(() => joining && void merge(joining, true))
  const joinKey = joining?.map((e) => e.id).join()
  useEffect(() => {
    if (joinKey) join()
  }, [joinKey])

  if (!runs || !pulls || data === undefined) return null
  const sessionRun = session ? (runs.find((r) => r.id === session.runId) ?? session.draft) : undefined
  const startSession = (run: Banner, isNew = false) => {
    setSession({ runId: run.id, ...(isNew ? { draft: run } : {}), slots: [], added: 0, startedAt: new Date().toISOString(), logged: 0 })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  // On a banner that's running, "Log pulls" means now, which can take a new entry. An older one is filled in.
  const logOn = (run: Banner) => {
    const banner = data && builtInBanner(cfg, withEnds(cfg, data), run)
    const today = todayISO()
    if (!banner || !hasOpened(banner, today, Date.now()) || isOver(banner, today, Date.now())) return startSession(run)
    const next = startRun(game, cfg, banner, runs, pulls)
    startSession(next.run, next.isNew)
  }
  // Always at the top: the live logger while pulling, otherwise the banners to pull on.
  const live =
    session && sessionRun ? (
      <PullSessionPanel
        game={game}
        cfg={cfg}
        data={data}
        run={sessionRun}
        runs={runs}
        pulls={pulls}
        rows={rows}
        session={session}
        setSession={setSession}
        onEdit={setEditing}
        onFinished={(id) => void checkLater(id)}
        keptApart={askToMerge ? settings.pullsKeptApart : null}
        onMerge={(entries) => void merge(entries)}
        onPoint={point}
      />
    ) : (
      <BannerPicker game={game} cfg={cfg} data={data} runs={runs} pulls={pulls} onStart={startSession} onOutside={(tab) => !shownTabs.includes(tab) && setPicked({ ...picked, ids: [tab] })} />
    )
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
      onDeleted={(runId) => {
        // An entry that isn't a banner goes with its only unit.
        if (bannerType(cfg, runs.find((r) => r.id === runId)?.type ?? '')?.outside) void dropEmptyRun(runId)
        else void checkLater(runId)
      }}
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
  // Newest first by when they were pulled on: banners overlap, so the one that began last isn't always the last one pulled on.
  const shownRuns = inPulledOrder(runs, pulls)
    .reverse()
    .filter((r) => byKinds || shownTypes.has(r.type))
    .filter((r) => !byKinds || (kindsOf(bannerType(cfg, r.type)) ?? allKinds).some((k) => filters.kinds!.includes(k)))
  // Units the filler would like confirmed maxed, for the banners in view.
  const needs = fillerNeeds(cfg, data, shownRuns, pulls, maxed, settled)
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
      {byKinds ? (
        <ShownPicker
          choices={allKinds.map((k) => ({ id: k, name: kindInfo(cfg, k).name, count: runs.filter((r) => kindsOf(bannerType(cfg, r.type))?.includes(k)).length }))}
          picked={picked.ids}
          several={picked.several}
          onPick={(ids, several) => setPicked({ ids, several })}
        />
      ) : (
        <ShownPicker
          choices={tabs.map((t) => ({ id: t.id, name: t.name, count: runs.filter((r) => t.types.includes(r.type)).length }))}
          picked={picked.ids}
          several={picked.several}
          onPick={(ids, several) => setPicked({ ids, several })}
        />
      )}
      <div className="filters">
        <input placeholder="Search names, banners, C2…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={filters.minRarity} onChange={(e) => saveFilters({ minRarity: Number(e.target.value) })} title="Lower rarities are hidden">
          {[...cfg.rarities].reverse().map((r, i) => (
            <option key={r} value={r}>
              {i === 0 ? 'All rarities' : `${rarityName(cfg, r)} and up`}
            </option>
          ))}
        </select>
        <select value="" onChange={(e) => e.target.value && jump(e.target.value)} className="jump">
          <option value="">Jump to banner…</option>
          {shownRuns.map((r) => (
            <option key={r.id} value={r.id}>
              {formatDate(r.startDate)} · {shownName(cfg, r.name)}
              {entriesOf(cfg, runs, r).length > 1 && ` (from ${formatDate(firstDay(r, pulls))})`}
            </option>
          ))}
        </select>
        <div className="checks">
          <label className="check">
            <input type="checkbox" checked={filters.hidePastMax} onChange={(e) => saveFilters({ hidePastMax: e.target.checked })} />
            Hide maxed dupes
          </label>
          <label className="check">
            <input type="checkbox" checked={showHidden} onChange={(e) => setShowHidden(e.target.checked)} />
            Show hidden ({hiddenCount})
          </label>
          {canFill && (
            <span className="check-help">
              <label className="check">
                <input
                  type="checkbox"
                  checked={!!saved.showFiller}
                  onChange={(e) => {
                    saveFilters({ showFiller: e.target.checked })
                    // Ask once per game; after that only when too few maxed units are known for a natural mix.
                    const asked = settings.pullMaxedAsked || settings.pullMaxed.length > 0
                    if (e.target.checked && (needs.have != null || (!asked && knownCount < units.length))) reviewMaxed()
                  }}
                />
                Fill unlogged pulls
              </label>
              <FillerHelp cfg={cfg} />
              {saved.showFiller && (
                <button className="link subtle nowrap" onClick={reviewMaxed} title="Choose which units the made-up pulls may use">
                  Maxed units: {knownCount} known · review{needs.have != null ? ' (more needed)' : ''}
                </button>
              )}
            </span>
          )}
        </div>
      </div>
      <PullStats cfg={cfg} runs={runs} rows={rows} />
      {filters.hiddenNames.length > 0 && (
        <p className="hint">
          Hidden by name:{' '}
          {filters.hiddenNames.map((n) => (
            <button key={n} className="chip-btn" title="Show it again" onClick={() => saveFilters({ hiddenNames: filters.hiddenNames.filter((x) => x !== n) })}>
              {shownName(cfg, n)} ✕
            </button>
          ))}
        </p>
      )}
      {sections.length === 0 && <p className="muted">Nothing matches.</p>}
      {sections.map(({ run, all, list }) => {
        const entries = entriesOf(cfg, runs, run)
        const part = entries.length > 1 ? { n: entries.findIndex((r) => r.id === run.id) + 1, of: entries.length } : null
        return (
        <RunSection
          key={run.id}
          run={run}
          part={part}
          // On the newest part only, and not while it's being pulled on.
          onMerge={part?.n === part?.of && !entries.some((r) => r.id === pulling) && !entries[0].joined?.length ? () => void merge(entries) : undefined}
          onPoint={(on) => point(on ? entries : [])}
          pointed={pointed.includes(run.id)}
          all={all}
          // While pulling live, a batch goes past hard pity until its 5★ is filled in.
          wrong={run.id === sessionRun?.id && !session?.done ? [] : impossiblePity(cfg, run, pulls)}
          list={list}
          cfg={cfg}
          owners={ownersText(cfg, data, run.featured)}
          from={part || (!byKinds && shownTabs.length > 1) ? firstDay(run, pulls) : run.startDate}
          hidden={(r) => !r.filler && !pullVisible(r, filters)}
          onEdit={setEditing}
          onEditRun={() => setEditingRun(run)}
          onLog={() => logOn(run)}
        />
        )
      })}
      {editor}
      <RunEditor
        run={editingRun}
        entries={editingRun ? entriesOf(cfg, runs, editingRun) : []}
        cfg={cfg}
        count={editingRun ? pulls.filter((p) => p.bannerId === editingRun.id).length : 0}
        onClose={() => setEditingRun(null)}
        onDeleted={(id) => session?.runId === id && setSession(null)}
        onSaved={(id) => void checkLater(id)}
        onMerge={() => editingRun && void merge(entriesOf(cfg, runs, editingRun))}
        onSplit={() => editingRun && void split(editingRun.id)}
      />
      {data && !session && <MergeNotice game={game} cfg={cfg} data={data} runs={runs} pulls={pulls} onMerge={(entries) => void merge(entries)} onPoint={point} />}
      {shownAsOne && (
        <UndoBar change={shownAsOne} ms={8000} onClose={() => setShownAsOne(null)}>
          <span>
            <b>{shownAsOne.name}</b> is now one entry
          </span>
          <button className="link" onClick={() => void split(shownAsOne.id)}>
            Undo
          </button>
        </UndoBar>
      )}
      <LaterFixes fixes={fixes} cfg={cfg} onClose={() => setFixes([])} />
      {canFill && (
        <FillerConfirm
          open={confirming}
          cfg={cfg}
          needs={needs}
          units={units}
          proven={proven}
          confirmed={settings.pullMaxed}
          pulls={pulls}
          onSave={(names) => void setGameSetting(game.id, 'pullMaxed', names)}
          onClose={() => setConfirming(false)}
        />
      )}
    </div>
  )
}

function RunSection({
  run,
  part,
  onMerge,
  onPoint,
  pointed,
  all,
  wrong,
  list,
  cfg,
  owners,
  from,
  hidden,
  onEdit,
  onEditRun,
  onLog,
}: {
  run: Banner
  /** Which of the banner's entries it is, when there are several. */
  part: { n: number; of: number } | null
  /** Shows all its parts as one entry. Absent: not offered here. */
  onMerge?: () => void
  /** Pointing at the button for that, or not anymore. */
  onPoint: (on: boolean) => void
  /** It's one of the entries that button would put together. */
  pointed: boolean
  all: PullRow[]
  wrong: ReturnType<typeof impossiblePity>
  list: PullRow[]
  cfg: PullConfig
  /** Whose weapons the banner features (empty when it features none). */
  owners: string
  /** First day pulled on. Shown when it isn't the banner's first day, as the list goes by it. */
  from: string
  hidden: (r: PullRow) => boolean
  onEdit: (r: PullRow) => void
  onEditRun: () => void
  onLog: () => void
}) {
  const t = bannerType(cfg, run.type)
  if (t?.outside) {
    const row = all[0]
    if (!row) return null
    return (
      <section className="run" id={`run-${run.id}`}>
        <header className="run-head">
          <div>
            <h2 className={pullClass(cfg, row.pull.rarity, row.pull.kind, kindsOf(t))}>
              {shownName(cfg, row.pull.name)} {row.dupe.label && <span className={`dupe ${row.dupe.isNew ? 'new' : ''}`}>{row.dupe.label}</span>}
            </h2>
            <div className="muted small">
              {t.name} · {formatDate(run.startDate)}
            </div>
          </div>
          <button className="link subtle" onClick={() => onEdit(row)}>
            Edit
          </button>
        </header>
      </section>
    )
  }
  const tops = all.filter((r) => r.top)
  const logged = all.some((r) => !r.filler)
  return (
    <section className={pointed ? 'run pointed' : 'run'} id={`run-${run.id}`}>
      <header className="run-head">
        <div>
          <h2>{shownName(cfg, run.name)}</h2>
          {owners && <div className="owners small">{owners}</div>}
          <div className="muted small">
            {t?.name ?? run.type} · {formatDate(run.startDate)}
            {part && <> · <span className="unit" title="This banner has several entries, because another one that shares its pity was pulled on in between">part {part.n} of {part.of}</span></>}
            {from !== run.startDate && <> · <span className="unit">pulled from {formatDate(from)}</span></>}
            {t?.choose && run.featured.length > 0 && <> · {run.featured.map((n) => shownName(cfg, n)).join(', ')}</>}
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
            {part && onMerge && (
              <button
                className="link subtle"
                onClick={onMerge}
                onMouseEnter={() => onPoint(true)}
                onMouseLeave={() => onPoint(false)}
                onFocus={() => onPoint(true)}
                onBlur={() => onPoint(false)}
                title={`Lists its ${part.of} parts together. Pity and results stay the same, you can keep pulling, and you can switch back`}
              >
                Show as one entry
              </button>
            )}
            <button className="link subtle" onClick={onLog}>
              Log pulls
            </button>
            <button className="link subtle" onClick={onEditRun}>
              Edit
            </button>
          </span>
        </div>
      </header>
      {wrong.length > 0 && t && (
        <p className="run-warning">
          ⚠ {wrong.map((w) => (w.pull ? `${shownName(cfg, w.pull.name)} at ${w.pity} pity` : `${w.pity} pity with no ${t.featuredPity ? 'featured item' : rarityName(cfg, cfg.rarities[0])}`)).join(', ')}:
          this banner gives one within {t.hardPity}. Check the pull numbers, the pull count and the pity carried in, or whether one wasn’t logged.
        </p>
      )}
      {tops.length > 0 && (
        <div className="chips run-tops">
          {tops.map((r) => (
            <span key={r.pull.id} className={`chip rarity-${rarityColor(cfg, r.pull.rarity)} outcome-${r.outcome ?? 'none'}`}>
              {shownName(cfg, r.pull.name)}
              {r.pity != null && <> · {r.pity}</>}
              {outcomeTag(r, cfg) && <> · {outcomeTag(r, cfg)}</>}
            </span>
          ))}
        </div>
      )}
      {list.length > 0 ? (
        <div className="wide">
          <table className="data pulls-table">
            <tbody>
              {/* Newest first; what was bought in the spark shop stays on top. */}
              {[...list].reverse().sort((a, b) => Number(b.pull.spark != null) - Number(a.pull.spark != null)).map((r) => (
                <tr
                  key={r.pull.id}
                  className={r.filler ? 'filler' : `clickable ${hidden(r) ? 'dim' : ''}`}
                  onClick={r.filler ? undefined : () => onEdit(r)}
                  title={r.filler ? 'Not logged: made up to fill the gap' : undefined}
                >
                  <td className="n pull-n" title={r.pull.free ? undefined : t?.numberBy === 'banner' ? 'Pulls on this banner' : `Pity (pull ${r.pull.n} on this banner)`}>{r.pull.free ? 'free' : r.number}</td>
                  <td className={`pull-name ${pullClass(cfg, r.pull.rarity, r.pull.kind, kindsOf(t))} ${r.outcome ? `outcome-${r.outcome}` : ''}`}>
                    {shownName(cfg, r.pull.name)}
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
                    {outcomeTag(r, cfg) && <span className={`badge outcome-${r.outcome ?? 'spark'}`}>{outcomeTag(r, cfg)}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="hint">{logged ? 'All pulls on this banner are hidden by the filters.' : 'No pulls logged.'}</p>
      )}
    </section>
  )
}
