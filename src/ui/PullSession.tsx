import { useMemo, useState, type CSSProperties } from 'react'
import { bannerType, isStandard, kindInfo, kindsOf, pullNumber, rarityName, type PullRow } from '../calc/pulls'
import { ownersText, shownName } from '../calc/names'
import {
  allBanners,
  bannersNow,
  cyclesLeft,
  findRun,
  newRun,
  openSlots,
  pullDate,
  quickPicks,
  recentRuns,
  runName,
  runNow,
  searchItems,
  setPity,
  standardChoices,
  type BannerChoice,
  type ItemInfo,
} from '../calc/session'
import { db } from '../db/db'
import { dropEmptyRun, saveRun } from '../db/runs'
import type { Banner, Pull } from '../db/types'
import { bannerArt } from '../games/bannerart'
import type { PullData } from '../games/pulldata'
import { VERSIONS } from '../games/versions'
import type { GameConfig, PullConfig, PullKind } from '../games/types'
import { formatDate, todayISO } from '../lib/dates'
import { newId } from '../lib/id'
import { FoldedCards } from './FoldedCards'
import { KindMark } from './KindMark'
import { startRun, type Session, type Slot } from './pullSessionState'
import { pullClass } from './pullStyle'

// Live logging: pick a banner, then the pull counter (+1 / +10) opens slots to fill in as you pull.

const slotKey = (s: Slot) => (s.free != null ? `f${s.n}-${s.free}` : `${s.n}`)

/** The logged pull in a slot, if any. Free pulls at the same number are matched in the order they were logged. */
function pullInSlot(runPulls: Pull[], slot: Slot): Pull | undefined {
  if (slot.free == null) return runPulls.find((p) => p.n === slot.n && !p.free)
  const free = runPulls.filter((p) => p.n === slot.n && p.free).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  return free[slot.free]
}

// ---- Picking a banner ----

export function BannerPicker({
  game,
  cfg,
  data,
  runs,
  pulls,
  onStart,
}: {
  game: GameConfig
  cfg: PullConfig
  data: PullData | null
  runs: Banner[]
  pulls: Pull[]
  onStart: (run: Banner, isNew: boolean) => void
}) {
  const today = todayISO()
  const now = data ? bannersNow(cfg, data, today) : [...recentRuns(cfg, runs, VERSIONS[game.id], today), ...standardChoices(cfg)]
  const older = data ? allBanners(cfg, data).filter((b) => b.startDate <= today && !now.some((n) => n.type === b.type && n.startDate === b.startDate && n.name === b.name)) : []
  const [manual, setManual] = useState(now.length === 0)

  const start = (c: BannerChoice) => {
    const { run, isNew } = startRun(game, cfg, c, runs, pulls)
    onStart(run, isNew)
  }

  return (
    <div className="session picker">
      <h2>What are you pulling on?</h2>
      <FoldedCards
        className="banner-choices"
        noun="banners"
        cards={now.map((c) => (
          <BannerButton key={`${c.type}|${c.startDate}|${c.name}`} art={bannerArt(game.id, c)} cfg={cfg} data={data} choice={c} runs={runs} pulls={pulls} onPick={() => start(c)} />
        ))}
      />
      <div className="row">
        {older.length > 0 && (
          <select
            value=""
            onChange={(e) => {
              const c = older[Number(e.target.value)]
              if (c) start(c)
            }}
          >
            <option value="">An older banner…</option>
            {older.map((c, i) => (
              <option key={i} value={i}>
                {formatDate(c.startDate)} · {shownName(cfg, c.name)} ({ownersText(cfg, data, c.featured) || (bannerType(cfg, c.type)?.name ?? c.type)})
              </option>
            ))}
          </select>
        )}
        <button className="link subtle" onClick={() => setManual(!manual)}>
          {manual ? 'Hide' : 'Not listed? Add it by hand'}
        </button>
      </div>
      {manual && <ManualBanner cfg={cfg} onAdd={start} />}
    </div>
  )
}

function BannerButton({ art, cfg, data, choice, runs, pulls, onPick }: { art?: string; cfg: PullConfig; data: PullData | null; choice: BannerChoice; runs: Banner[]; pulls: Pull[]; onPick: () => void }) {
  const t = bannerType(cfg, choice.type)
  const owners = ownersText(cfg, data, choice.featured, t?.weaponArt)
  const cycles = data ? cyclesLeft(cfg, data, choice, todayISO()) : undefined
  const run = findRun(cfg, runs, choice)
  const state = run ? runNow(cfg, run, pulls) : newRun(cfg, choice, runs, pulls)
  const pity = 'pity' in state ? state.pity : state.startPity
  const guaranteed = 'guaranteed' in state ? state.guaranteed : state.startGuaranteed
  return (
    <button className={art ? `banner-choice art${t?.weaponArt ? ' weapon-art' : ''}` : 'banner-choice'} style={art ? ({ '--art': `url("${art}")` } as CSSProperties) : undefined} onClick={onPick}>
      {/* Cut off with … on a narrow card; pointing at it shows the whole name. */}
      <strong title={shownName(cfg, choice.name)}>{shownName(cfg, choice.name)}</strong>
      {owners && <span className="owners small" title={owners}>{owners}</span>}
      <span className="muted small">{t?.name ?? choice.type}</span>
      {/* On its own line, so it stays on the dark side of the art. */}
      {choice.endDate ? (
        <span className="muted small nowrap">
          until {formatDate(choice.endDate)}
          {choice.endNote === 'estimate' && <span className="estimate"> (estimate)</span>}
        </span>
      ) : choice.endNote === 'unknown' ? (
        <span className="estimate small nowrap">{cycles ? `${cycles} banner cycle${cycles === 1 ? '' : 's'} left` : 'end date not known yet'}</span>
      ) : (
        run && choice.featured.length > 0 && <span className="muted small nowrap">from {formatDate(choice.startDate)}</span>
      )}
      <span className="small">
        {run ? `Continue · ${run.pulls} pulls` : 'Start'} · pity {pity}
        {guaranteed ? ', guaranteed' : ''}
      </span>
    </button>
  )
}

function ManualBanner({ cfg, onAdd }: { cfg: PullConfig; onAdd: (c: BannerChoice) => void }) {
  const types = cfg.bannerTypes.filter((t) => !isStandard(t) && !t.retired)
  const [type, setType] = useState(types[0]?.id ?? '')
  const [featured, setFeatured] = useState('')
  const [minor, setMinor] = useState('')
  const [date, setDate] = useState(todayISO())
  const list = (s: string) =>
    s
      .split(',')
      .map((x) => x.trim())
      .filter(Boolean)
  const f = list(featured)
  // Where pity counts to the featured item, the rarity names say "Featured" already: name the kind.
  const picked = bannerType(cfg, type)
  const what = picked?.featuredPity ? kindInfo(cfg, picked.kind).name : rarityName(cfg, cfg.rarities[0])
  const other = picked?.featuredPity ? 'Other featured items' : `Featured ${rarityName(cfg, cfg.rarities[1] ?? cfg.rarities[0])}`
  return (
    <div className="custom-item">
      <div className="row">
        <select value={type} onChange={(e) => setType(e.target.value)}>
          {types.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} title="First day of the banner" />
      </div>
      <input placeholder={`Featured ${what} (commas between names)`} value={featured} onChange={(e) => setFeatured(e.target.value)} />
      <input placeholder={`${other} (optional)`} value={minor} onChange={(e) => setMinor(e.target.value)} />
      <div className="actions">
        <button
          className="primary"
          disabled={f.length === 0 || !date}
          onClick={() => onAdd({ type, name: runName(cfg, { type, featured: f }), startDate: date, endDate: '', featured: f, featuredMinor: list(minor), title: '' })}
        >
          Start pulling
        </button>
      </div>
    </div>
  )
}

// ---- The live counter ----

export function PullSessionPanel({
  game,
  cfg,
  data,
  run,
  pulls,
  rows,
  session,
  setSession,
  onEdit,
  onFinished,
}: {
  game: GameConfig
  cfg: PullConfig
  data: PullData | null
  run: Banner
  pulls: Pull[]
  rows: PullRow[]
  session: Session
  setSession: (s: Session | null) => void
  onEdit: (r: PullRow) => void
  /** Pulling on this run is done: check whether later banners need their starting pity updated. */
  onFinished: (runId: string) => void
}) {
  const t = bannerType(cfg, run.type)
  const owners = ownersText(cfg, data, run.featured)
  const runPulls = useMemo(() => pulls.filter((p) => p.bannerId === run.id), [pulls, run.id])
  const now = runNow(cfg, run, pulls)
  const [active, setActive] = useState<string | null>(null)
  const [pityText, setPityText] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const top = cfg.rarities[0]
  const mid = cfg.rarities[1] ?? top

  const emptySlots = session.slots.filter((s) => !pullInSlot(runPulls, s))
  const activeSlot = session.slots.find((s) => slotKey(s) === active) ?? emptySlots[0] ?? null
  const gotFeatured = rows.some((r) => r.run.id === run.id && (r.outcome === 'win' || r.outcome === 'guaranteed' || r.outcome === 'spark'))

  async function add(count: number, free = false) {
    if (free) {
      const used = runPulls.filter((p) => p.n === run.pulls && p.free).length
      setSession({ ...session, slots: Array.from({ length: count }, (_, i) => ({ n: run.pulls, free: used + i })), added: 0, done: false })
    } else {
      const slots = openSlots(run, count).map((n) => ({ n }))
      await saveRun(run, { pulls: run.pulls + count })
      setSession({ ...session, slots, added: count, done: false })
    }
    setActive(null)
    setSearch('')
  }

  async function undo() {
    const logged = session.slots.map((s) => pullInSlot(runPulls, s)).filter((p): p is Pull => !!p)
    if (logged.length && !confirm(`Undo the last ${session.slots.length > 1 ? `${session.slots.length}-pull` : 'pull'}? Its ${logged.length} logged result(s) are removed too.`)) return
    await db.pulls.bulkDelete(logged.map((p) => p.id))
    if (session.added) await db.banners.update(run.id, { pulls: Math.max(0, run.pulls - session.added), updatedAt: new Date().toISOString() })
    if (session.draft) await dropEmptyRun(run.id)
    setSession({ ...session, slots: [], added: 0 })
  }

  async function fill(item: ItemInfo) {
    if (!activeSlot) return
    const existing = pullInSlot(runPulls, activeSlot)
    const date = existing?.date ?? pullDate(cfg, data, run, pulls, activeSlot.n, todayISO())
    const pull: Pull = {
      id: existing?.id ?? newId(),
      gameId: game.id,
      bannerId: run.id,
      n: activeSlot.n,
      ...(activeSlot.free != null ? { free: true } : {}),
      name: item.name,
      rarity: item.rarity,
      kind: item.kind,
      ...(date ? { date } : {}),
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    }
    // The first thing on a new banner can be a free pull.
    if (session.draft) await saveRun(run)
    await db.pulls.put(pull)
    // On to the next empty slot after this one.
    const i = session.slots.findIndex((s) => slotKey(s) === slotKey(activeSlot))
    const next = session.slots.slice(i + 1).find((s) => !pullInSlot(runPulls, s) && slotKey(s) !== slotKey(activeSlot))
    setActive(next ? slotKey(next) : null)
    setSearch('')
  }

  async function clearSlot(slot: Slot) {
    const p = pullInSlot(runPulls, slot)
    if (p) await db.pulls.delete(p.id)
    if (p && session.draft) await dropEmptyRun(run.id)
    setActive(slotKey(slot))
  }

  async function savePity() {
    if (pityText == null) return
    const n = Number(pityText)
    setPityText(null)
    if (!Number.isFinite(n) || n < 0) return
    const changes = setPity(cfg, run, pulls, n)
    // Kept in the session too: that's the only copy until the first pull, or after undoing it.
    if (session.draft) setSession({ ...session, draft: { ...session.draft, startPity: changes.startPity } })
    await db.banners.update(run.id, { ...changes, updatedAt: new Date().toISOString() })
  }

  const picks = data ? quickPicks(cfg, data, run, pulls) : []
  const found = data ? searchItems(data, search, undefined, (n) => shownName(cfg, n)) : []
  const custom = search.trim()
  // Added by hand: the banner's own kinds first, then the rest.
  const customKinds = [...new Set([...(kindsOf(t) ?? []), ...(Object.keys(cfg.kinds) as PullKind[])])]
  const sessionRows = rows.filter((r) => r.pull.createdAt >= session.startedAt && r.pull.rarity >= mid && !r.filler)
  const prefixes = [...new Set(Object.values(cfg.kinds).map((k) => k.dupe.prefix))].join('/')
  const step = t?.pullsOf

  if (session.done) {
    return (
      <div className="session done">
        <div className="form-head">
          <h2>Before you go: check the dupe tags</h2>
          <button onClick={() => setSession(null)} aria-label="Close">
            ✕
          </button>
        </div>
        <p>
          Anything you got from the standard banner, the shop or events since your last copy isn't logged here, so a {prefixes} level below can be one too
          low. Click a pull to fix it; later copies follow.
        </p>
        {sessionRows.length ? (
          <div className="chips">
            {sessionRows.map((r) => (
              <button key={r.pull.id} className={`chip-btn ${pullClass(cfg, r.pull.rarity, r.pull.kind, kindsOf(t))}`} onClick={() => onEdit(r)}>
                {shownName(cfg, r.pull.name)}
                <KindMark kind={r.pull.kind} cfg={cfg} bannerKinds={kindsOf(t)} />
                {r.dupe.copy && <span className="dupe copy">x{r.dupe.copy}</span>}
                {r.dupe.label && <span className={`dupe ${r.dupe.isNew ? 'new' : ''}`}>{r.dupe.label}</span>}
              </button>
            ))}
          </div>
        ) : (
          <p className="muted">Nothing logged this session.</p>
        )}
        <div className="actions">
          <button className="primary" onClick={() => setSession(null)}>
            All good
          </button>
          <button onClick={() => setSession({ ...session, done: false })}>Keep pulling</button>
        </div>
      </div>
    )
  }

  return (
    <div className="session">
      <div className="form-head">
        <div>
          <h2>{shownName(cfg, run.name)}</h2>
          {owners && <div className="owners small">{owners}</div>}
          <div className="muted small">
            {t?.name ?? run.type}
            {run.featuredMinor.length > 0 && <> · with {run.featuredMinor.join(', ')}</>}
          </div>
        </div>
        <div className="actions">
          <button onClick={() => setSession(null)} title="Pick another banner">
            Switch banner
          </button>
          <button
            className="primary"
            onClick={() => {
              // Nothing pulled on a new banner: nothing was saved, so nothing to check.
              if (session.draft && run.pulls === 0 && runPulls.length === 0) return setSession(null)
              setSession({ ...session, slots: [], done: true })
              onFinished(run.id)
            }}
          >
            Done
          </button>
        </div>
      </div>

      <div className="counter">
        <label className="pity">
          <span className="muted small">Pity</span>
          <input
            type="number"
            min={0}
            value={pityText ?? now.pity}
            onChange={(e) => setPityText(e.target.value)}
            onBlur={() => void savePity()}
            onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
            title="Type the pity the game shows to correct it"
          />
        </label>
        <div className="counter-info small">
          <span>
            Pull <b>{run.pulls}</b> on this banner
          </span>
          {t?.rateUp != null && <span>Next {rarityName(cfg, top)}: {now.guaranteed ? <b className="good">guaranteed</b> : `a ${Math.round(t.rateUp * 100)}/${100 - Math.round(t.rateUp * 100)}`}</span>}
          <span className="muted">
            {rarityName(cfg, top)} by {t?.hardPity ?? '?'} ({Math.max(0, (t?.hardPity ?? 0) - now.pity)} to go)
          </span>
          {t?.spark != null && !gotFeatured && (
            <span className="muted">
              Featured by pull {t.spark} ({Math.max(0, t.spark - run.pulls)} to go)
            </span>
          )}
        </div>
        <div className="counter-buttons">
          {!step && <button onClick={() => void add(1)}>+1</button>}
          <button className="primary" onClick={() => void add(step ?? 10)}>
            +{step ?? 10}
          </button>
          {t?.freePulls != null && (
            <button onClick={() => void add(t.freePulls!, true)} title="Doesn't count toward pity">
              Free {t.freePulls}
            </button>
          )}
          {session.slots.length > 0 && (
            <button className="link subtle" onClick={() => void undo()}>
              Undo
            </button>
          )}
        </div>
      </div>

      {session.slots.length > 0 && (
        <>
          <div className="slots">
            {session.slots.map((s) => {
              const p = pullInSlot(runPulls, s)
              const row = p && rows.find((r) => r.pull.id === p.id)
              const isActive = activeSlot && slotKey(activeSlot) === slotKey(s)
              return (
                <div key={slotKey(s)} className={`slot ${isActive ? 'active' : ''} ${p ? 'filled' : ''}`} onClick={() => setActive(slotKey(s))}>
                  <span className="slot-n">{s.free != null ? `free ${s.free + 1}` : pullNumber(cfg, run, rows, s.n)}</span>
                  {p ? (
                    <>
                      <span className={`pull-name ${pullClass(cfg, p.rarity, p.kind, kindsOf(t))}`}>
                        {shownName(cfg, p.name)}
                        <KindMark kind={p.kind} cfg={cfg} bannerKinds={kindsOf(t)} />
                      </span>
                      {row && (row.dupe.label || row.outcome) && (
                        <span className="slot-tag">
                          {row.dupe.copy && <span className="dupe copy">x{row.dupe.copy}</span>}
                          {row.dupe.label && <span className={`dupe ${row.dupe.isNew ? 'new' : ''}`}>{row.dupe.label}</span>}
                          {row.pity != null && <span className="muted"> {row.pity}</span>}
                        </span>
                      )}
                      <button
                        className="slot-clear"
                        title="Clear"
                        onClick={(e) => {
                          e.stopPropagation()
                          void clearSlot(s)
                        }}
                      >
                        ✕
                      </button>
                    </>
                  ) : (
                    <span className="muted">—</span>
                  )}
                </div>
              )
            })}
          </div>
          {activeSlot ? (
            <div className="picks">
              <div className="muted small">
                {activeSlot.free != null ? `Free pull ${activeSlot.free + 1}` : `${t?.numberBy === 'banner' ? 'Pull' : 'Pity'} ${pullNumber(cfg, run, rows, activeSlot.n)}`}: pick what you got. Leave slots you don't care about
                empty.
              </div>
              <div className="pick-list">
                {picks.map((i) => (
                  <button key={i.name} className={`pick ${pullClass(cfg, i.rarity, i.kind, kindsOf(t))}`} onClick={() => void fill(i)}>
                    {shownName(cfg, i.name)}
                    <KindMark kind={i.kind} cfg={cfg} bannerKinds={kindsOf(t)} />
                  </button>
                ))}
              </div>
              <input placeholder="Something else? Type a name…" value={search} onChange={(e) => setSearch(e.target.value)} />
              {custom && (
                <div className="pick-list">
                  {found.map((i) => (
                    <button key={i.name} className={`pick ${pullClass(cfg, i.rarity, i.kind, kindsOf(t))}`} onClick={() => void fill(i)}>
                      {shownName(cfg, i.name)}
                      <KindMark kind={i.kind} cfg={cfg} bannerKinds={kindsOf(t)} /> <span className="muted small">{rarityName(cfg, i.rarity)}</span>
                    </button>
                  ))}
                  {!found.some((i) => i.name.toLowerCase() === custom.toLowerCase()) &&
                    customKinds.flatMap((kind) =>
                      cfg.rarities.map((r) => (
                        <button key={`${kind}|${r}`} className="pick" onClick={() => void fill({ name: custom, rarity: r, kind })}>
                          Add “{custom}” as {rarityName(cfg, r)} {kindInfo(cfg, kind).name.toLowerCase()}
                        </button>
                      )),
                    )}
                </div>
              )}
            </div>
          ) : (
            <p className="hint">All slots filled. Pull again, or press Done when you're finished.</p>
          )}
        </>
      )}
      {session.slots.length === 0 && <p className="hint">Press +{step ?? 10} {step ? '' : 'or +1 '}as you pull, then fill in what you got.</p>}
    </div>
  )
}
