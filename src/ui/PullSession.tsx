import { useMemo, useRef, useState, type MouseEvent } from 'react'
import { flushSync } from 'react-dom'
import { bannerType, claimLeft, focusLeft, isStandard, kindInfo, kindsOf, nextIsFeatured, pullNumber, pullsBefore, rarityName, sameBanner, sparkLeft, type PullRow } from '../calc/pulls'
import { splitAround } from '../calc/entries'
import { ownersText, shownName } from '../calc/names'
import {
  allBanners,
  bannersNow,
  builtInBanner,
  cyclesLeft,
  hasOpened,
  findRun,
  openSlots,
  pickUp,
  pullDate,
  quickPicks,
  recentRuns,
  runName,
  runNow,
  searchItems,
  setPity,
  sparkChoices,
  standardChoices,
  validItems,
  type BannerChoice,
  type ItemInfo,
} from '../calc/session'
import { db } from '../db/db'
import { dropEmptyRun, saveRun } from '../db/runs'
import type { Banner, Pull } from '../db/types'
import { bannerArt } from '../games/bannerart'
import type { PullData } from '../games/pulldata'
import { VERSIONS } from '../games/versions'
import type { BannerType, GameConfig, PullConfig, PullKind } from '../games/types'
import { formatDate, todayISO, toISODate } from '../lib/dates'
import { newId } from '../lib/id'
import { FoldedCards } from './FoldedCards'
import { useNow } from './hooks'
import { KindMark } from './KindMark'
import { ChooseRateUps } from './ChooseRateUps'
import { withArt } from './artBackground'
import { OutsideUnit } from './OutsideUnit'
import { SparkShop } from './SparkShop'
import { startRun, type Session, type Slot } from './pullSessionState'
import { pullClass } from './pullStyle'

// Live logging: pick a banner, then the pull counter (+1 / +10) opens slots to fill in as you pull.

const slotKey = (s: Slot) => (s.free != null ? `f${s.n}-${s.free}` : `${s.n}`)

/** The logged pull in a slot, if any. Free pulls at the same number are matched in the order they were logged. */
function pullInSlot(runPulls: Pull[], slot: Slot): Pull | undefined {
  if (slot.free == null) return runPulls.find((p) => p.n === slot.n && !p.free)
  const free = runPulls.filter((p) => p.n === slot.n && p.free && p.spark == null).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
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
  onOutside,
}: {
  game: GameConfig
  cfg: PullConfig
  data: PullData | null
  runs: Banner[]
  pulls: Pull[]
  onStart: (run: Banner, isNew: boolean) => void
  /** A unit that didn't come from a banner was logged, on this tab. */
  onOutside: (tab: string) => void
}) {
  const today = todayISO()
  // So a banner shows up when it opens, also with the page already open.
  const clock = useNow()
  const now = data ? bannersNow(cfg, data, today, clock) : [...recentRuns(cfg, runs, VERSIONS[game.id], today), ...standardChoices(cfg)]
  const older = data ? allBanners(cfg, data).filter((b) => hasOpened(b, today, clock) && !now.some((n) => n.type === b.type && n.startDate === b.startDate && n.name === b.name)) : []
  const [manual, setManual] = useState(now.length === 0)
  const [adding, setAdding] = useState<BannerType | null>(null)
  const [choosing, setChoosing] = useState<BannerChoice | null>(null)
  /** The banners behind one card (BannerType.pickerGroup) are shown instead of the rest. */
  const [group, setGroup] = useState<string | null>(null)

  const start = (c: BannerChoice, chosen = false) => {
    if (!chosen && c.title && bannerType(cfg, c.type)?.choose && !findRun(cfg, runs, c)) return setChoosing(c)
    const { run, isNew } = startRun(game, cfg, c, runs, pulls)
    onStart(run, isNew)
  }

  if (adding) return <OutsideUnit game={game} cfg={cfg} type={adding} onClose={() => setAdding(null)} onAdded={() => onOutside(cfg.tabs?.find((t) => t.types.includes(adding.id))?.id ?? adding.id)} />
  if (choosing) {
    return <ChooseRateUps key={`${choosing.type}|${choosing.startDate}`} cfg={cfg} choice={choosing} art={bannerArt(game.id, choosing)} onCancel={() => setChoosing(null)} onDone={(c) => start(c, true)} />
  }
  const card = (c: BannerChoice) => <BannerButton key={`${c.type}|${c.startDate}|${c.name}`} art={bannerArt(game.id, c)} cfg={cfg} data={data} choice={c} runs={runs} pulls={pulls} clock={clock} onPick={() => start(c)} />
  const groupOf = (c: BannerChoice) => bannerType(cfg, c.type)?.pickerGroup
  if (group) {
    return (
      <div className="session picker">
        <div className="form-head">
          <h2>{group}: which one?</h2>
          <button onClick={() => setGroup(null)}>Back</button>
        </div>
        <FoldedCards key={group} className="banner-choices" noun="banners" cards={now.filter((c) => groupOf(c) === group).map(card)} />
      </div>
    )
  }
  return (
    <div className="session picker">
      <div className="form-head">
        <h2>What are you pulling on?</h2>
        {cfg.bannerTypes.map((t) => t.outside && (
          <button key={t.id} onClick={() => setAdding(t)}>
            {t.outside.button}
          </button>
        ))}
      </div>
      <FoldedCards
        className="banner-choices"
        noun="banners"
        cards={now.flatMap((c, i) => {
          const name = groupOf(c)
          if (!name) return [card(c)]
          // One card for all of them, where the first would be.
          const all = now.filter((o) => groupOf(o) === name)
          if (now.indexOf(all[0]) !== i) return []
          return [
            <button key={name} {...withArt('banner-choice', bannerArt(game.id, c))} onClick={() => setGroup(name)}>
              <strong>{name}</strong>
              <span className="muted small">{all.length} banners with their own pity</span>
              <span className="small">Choose one</span>
            </button>,
          ]
        })}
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
      {manual && <ManualBanner cfg={cfg} onAdd={(c) => start(c)} />}
    </div>
  )
}

function BannerButton({ art, cfg, data, choice, runs, pulls, clock, onPick }: { art?: string; cfg: PullConfig; data: PullData | null; choice: BannerChoice; runs: Banner[]; pulls: Pull[]; clock: number; onPick: () => void }) {
  const t = bannerType(cfg, choice.type)
  const owners = ownersText(cfg, data, choice.featured, t?.weaponArt)
  const cycles = data ? cyclesLeft(cfg, data, choice, todayISO(), clock) : undefined
  const { last: run, pulls: done, pity, sure: guaranteed } = pickUp(cfg, choice, runs, pulls, todayISO(), clock)
  // What a banner named by its title features: the player's own choice once it's made.
  const who = t?.titled && !t.dated ? (t.choose && !run ? `choose ${t.choose[0]} of ${choice.featured.length} ${rarityName(cfg, cfg.rarities[0])}` : (run ?? choice).featured.map((n) => shownName(cfg, n)).join(', ')) : ''
  return (
    <button {...withArt('banner-choice', art, t?.weaponArt)} onClick={onPick}>
      {/* Cut off with … on a narrow card; pointing at it shows the whole name. */}
      <strong title={shownName(cfg, choice.name)}>{shownName(cfg, choice.name)}</strong>
      {owners && <span className="owners small" title={owners}>{owners}</span>}
      {who && <span className="owners small" title={who}>{who}</span>}
      {t?.name !== choice.name && <span className="muted small">{t?.name ?? choice.type}</span>}
      {!choice.featured.length && t?.rateUp != null && <span className="estimate small">rate-ups not known yet</span>}
      {/* On its own line, so it stays on the dark side of the art. */}
      {choice.endDate ? (
        <span className="muted small nowrap">
          until {formatDate(choice.closes ? toISODate(new Date(choice.closes)) : choice.endDate)}
          {choice.endNote === 'estimate' && <span className="estimate"> (estimate)</span>}
        </span>
      ) : t?.openEnded ? (
        <span className="muted small nowrap">no end date</span>
      ) : choice.endNote === 'unknown' ? (
        <span className="estimate small nowrap">{cycles ? `${cycles} banner cycle${cycles === 1 ? '' : 's'} left` : 'end date not known yet'}</span>
      ) : (
        run && choice.featured.length > 0 && <span className="muted small nowrap">from {formatDate(choice.startDate)}</span>
      )}
      <span className="small">
        {run ? `Continue · ${done} pulls` : 'Start'} · pity {pity}
        {guaranteed ? ', guaranteed' : ''}
      </span>
    </button>
  )
}

function ManualBanner({ cfg, onAdd }: { cfg: PullConfig; onAdd: (c: BannerChoice) => void }) {
  const types = cfg.bannerTypes.filter((t) => !isStandard(t) && !t.retired && !t.outside)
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
  runs: saved,
  pulls,
  rows,
  session,
  setSession,
  onEdit,
  onFinished,
  keptApart,
  onMerge,
  onPoint,
}: {
  game: GameConfig
  cfg: PullConfig
  data: PullData | null
  run: Banner
  runs: Banner[]
  pulls: Pull[]
  rows: PullRow[]
  session: Session
  setSession: (s: Session | null) => void
  onEdit: (r: PullRow) => void
  /** Pulling on this run is done: check whether later banners need their starting pity updated. */
  onFinished: (runId: string) => void
  /** Banners the user keeps in parts (see pullsKeptApart). Null: never mention that a banner is in parts. */
  keptApart: string[] | null
  /** Show a banner's entries as one. */
  onMerge: (entries: Banner[]) => void
  /** Pointing at the button for that (its entries), or not anymore (none). */
  onPoint: (entries: Banner[]) => void
}) {
  const t = bannerType(cfg, run.type)
  const owners = ownersText(cfg, data, run.featured)
  // The same picture as on the card that was clicked. By the built-in list: a saved run can have another name or fewer rate-ups.
  const art = useMemo(() => bannerArt(game.id, (data && builtInBanner(cfg, allBanners(cfg, data), run)) ?? run), [game.id, cfg, data, run])
  const runPulls = useMemo(() => pulls.filter((p) => p.bannerId === run.id), [pulls, run.id])
  // The banner's other entries count too, from before another one that shares its pity was pulled on.
  const runs = useMemo(() => (saved.some((r) => r.id === run.id) ? saved : [...saved, run]), [saved, run])
  const before = pullsBefore(cfg, runs, run)
  const onBanner = before + run.pulls
  const now = runNow(cfg, run, pulls)
  const sure = nextIsFeatured(cfg, run, pulls, runs)
  const focus = focusLeft(cfg, run, pulls, runs)
  const claim = claimLeft(cfg, run, pulls)
  const [shopping, setShopping] = useState(false)
  const [active, setActive] = useState<string | null>(null)
  const [pityText, setPityText] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const searchBox = useRef<HTMLInputElement>(null)
  /** The cursor is in the search box: the first result is previewed in the active slot. */
  const [typing, setTyping] = useState(false)
  const top = cfg.rarities[0]
  const mid = cfg.rarities[1] ?? top

  const emptySlots = session.slots.filter((s) => !pullInSlot(runPulls, s))
  const activeSlot = session.slots.find((s) => slotKey(s) === active) ?? emptySlots[0] ?? null
  const bannerRows = rows.filter((r) => sameBanner(cfg, r.run, run))
  const gotFeatured = bannerRows.some((r) => (r.outcome === 'win' || r.outcome === 'guaranteed' || r.outcome === 'spark'))

  const lastFeatured = Math.max(0, ...bannerRows.filter((r) => r.outcome && r.outcome !== 'lost').map((r) => pullsBefore(cfg, runs, r.run) + r.pull.n))

  // A session with nothing logged isn't kept when the page is left (see keptSession).
  const logged = session.logged ?? 1

  async function add(count: number, free = false) {
    if (free) {
      const used = runPulls.filter((p) => p.n === run.pulls && p.free && p.spark == null).length
      setSession({ ...session, slots: Array.from({ length: count }, (_, i) => ({ n: run.pulls, free: used + i })), added: 0, logged: logged + 1, done: false })
    } else {
      const slots = openSlots(run, count).map((n) => ({ n }))
      await saveRun(run, { pulls: run.pulls + count })
      setSession({ ...session, slots, added: count, logged: logged + 1, done: false })
    }
    setActive(null)
    setSearch('')
  }

  /** Logs a unit that wasn't pulled: bought with spark, or given at a set number of pulls. */
  async function log(item: ItemInfo, n: number, spark?: number) {
    const date = pullDate(cfg, data, run, pulls, n, todayISO())
    if (session.draft) await saveRun(run)
    await db.pulls.put({
      id: newId(),
      gameId: game.id,
      bannerId: run.id,
      n,
      free: true,
      ...(spark != null ? { spark } : {}),
      name: item.name,
      rarity: item.rarity,
      kind: item.kind,
      ...(date ? { date } : {}),
      createdAt: new Date().toISOString(),
    })
  }

  function buy(item: ItemInfo, cost: number) {
    setSession({ ...session, logged: logged + 1 })
    void log(item, run.pulls, cost)
  }

  async function takeClaim() {
    const at = t!.claim!
    setSession({ ...session, slots: [{ n: at, free: runPulls.filter((p) => p.n === at && p.free && p.spark == null).length }], added: 0, logged: logged + 1, done: false })
    // The first featured unit is the one given; with none known, the slot stays open to pick from.
    if (run.featured[0]) await log({ name: run.featured[0], rarity: top, kind: t!.kind }, at)
  }

  async function undo() {
    const results = session.slots.map((s) => pullInSlot(runPulls, s)).filter((p): p is Pull => !!p)
    if (results.length && !confirm(`Undo the last ${session.slots.length > 1 ? `${session.slots.length}-pull` : 'pull'}? Its ${results.length} logged result(s) are removed too.`)) return
    await db.pulls.bulkDelete(results.map((p) => p.id))
    if (session.added) await db.banners.update(run.id, { pulls: Math.max(0, run.pulls - session.added), updatedAt: new Date().toISOString() })
    if (session.draft) await dropEmptyRun(run.id)
    setSession({ ...session, slots: [], added: 0, logged: Math.max(0, logged - 1) })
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
    // On to the next empty slot after this one. Before saving, so a name typed right away isn't wiped.
    const i = session.slots.findIndex((s) => slotKey(s) === slotKey(activeSlot))
    const next = session.slots.slice(i + 1).find((s) => !pullInSlot(runPulls, s) && slotKey(s) !== slotKey(activeSlot))
    setActive(next ? slotKey(next) : null)
    setSearch('')
    // The first thing on a new banner can be a free pull.
    if (session.draft) await saveRun(run)
    await db.pulls.put(pull)
  }

  /** Selects a slot, ready to type a name for it. Not on touch screens: the keyboard would cover the quick picks. */
  function selectSlot(slot: Slot, e: MouseEvent) {
    // Drawn right away: with every slot filled, the search box isn't there until one is selected.
    flushSync(() => {
      if (!activeSlot || slotKey(slot) !== slotKey(activeSlot)) setSearch('')
      setActive(slotKey(slot))
    })
    if ((e.nativeEvent as PointerEvent).pointerType === 'touch') return
    searchBox.current?.focus({ preventScroll: true })
    // Text left from before is replaced by typing.
    searchBox.current?.select()
  }

  async function clearSlot(slot: Slot) {
    const p = pullInSlot(runPulls, slot)
    if (p) await db.pulls.delete(p.id)
    if (p && session.draft) await dropEmptyRun(run.id)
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

  // What this banner can give, or null when that isn't known: then there's nothing to restrict to.
  const today = todayISO()
  const possible = useMemo(() => data && validItems(cfg, data, run, today), [cfg, data, run, today])
  // The quick picks always keep to it; the switch is only for the search.
  const picks = data ? quickPicks(cfg, data, run, pulls, possible) : []
  const valid = session.anyItem ? null : possible
  const found = data ? searchItems(data, search, undefined, (n) => shownName(cfg, n), valid) : []
  const custom = search.trim()
  // Shown in the active slot while typing. Enter, or a click on the slot, puts it there.
  const preview = typing ? found[0] : undefined
  // Added by hand: the banner's own kinds first, then the rest.
  const customKinds = [...new Set([...(kindsOf(t) ?? []), ...(Object.keys(cfg.kinds) as PullKind[])])]
  const sessionRows = rows.filter((r) => r.pull.createdAt >= session.startedAt && r.pull.rarity >= mid && !r.filler)
  const prefixes = [...new Set(Object.values(cfg.kinds).map((k) => k.dupe.prefix))].join('/')
  const step = t?.pullsOf

  if (session.done) {
    return (
      <div {...withArt('session live done', art, t?.weaponArt)}>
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
        {/* Only a remark: it's fine to leave the parts, and there's no wrong moment to change it. */}
        {(keptApart ? splitAround(cfg, runs, run, keptApart, todayISO()) : []).map((entries) => (
          <p key={entries[0].id} className="hint">
            {shownName(cfg, entries[0].name)} is listed in {entries.length} parts, because you pulled on another banner in between.{' '}
            <button
              className="link"
              onClick={() => onMerge(entries)}
              onMouseEnter={() => onPoint(entries)}
              onMouseLeave={() => onPoint([])}
              onFocus={() => onPoint(entries)}
              onBlur={() => onPoint([])}
            >
              Show as one entry
            </button>
          </p>
        ))}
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
    <div {...withArt('session live', art, t?.weaponArt)}>
      <div className="form-head">
        <div className="live-title">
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
            Pull <b>{onBanner}</b> on this banner
          </span>
          {t?.rateUp != null && <span>Next {rarityName(cfg, top)}: {sure ? <b className="good">guaranteed</b> : `a ${Math.round(t.rateUp * 100)}/${100 - Math.round(t.rateUp * 100)}`}</span>}
          <span className="muted">
            {rarityName(cfg, top)} by {t?.hardPity ?? '?'} ({Math.max(0, (t?.hardPity ?? 0) - now.pity)} to go)
          </span>
          {focus ? <span className="muted">Guaranteed after {focus} more pulls</span> : null}
          {claim ? (
            <span className="muted">
              {run.featured[0] ? shownName(cfg, run.featured[0]) : `Limited ${rarityName(cfg, top)}`} at pull {t?.claim} ({claim} to go)
            </span>
          ) : null}
          {t?.sparkAgain && t.spark != null && (
            <span className="muted">
              Featured within {t.spark} ({Math.max(0, t.spark + lastFeatured - onBanner)} to go)
            </span>
          )}
          {t?.spark != null && !t.sparkAgain && !gotFeatured && (
            <span className="muted">
              Featured by pull {t.spark} ({Math.max(0, t.spark - onBanner)} to go)
            </span>
          )}
        </div>
        <div className="counter-buttons">
          {!step && <button onClick={() => void add(1)}>+1</button>}
          <button className="primary" onClick={() => void add(step ?? 10)}>
            +{step ?? 10}
          </button>
          {claim === 0 && (
            <button onClick={() => void takeClaim()} title="An extra you claim in game at this many pulls, on top of what you pulled. Doesn't change your pity">
              Claim at {t?.claim}
            </button>
          )}
          {t?.shop && (
            <button aria-expanded={shopping} onClick={() => setShopping(!shopping)}>
              Buy with spark
            </button>
          )}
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

      {shopping && t?.shop && (
        <SparkShop cfg={cfg} choices={sparkChoices(cfg, data, run)} left={sparkLeft(run, pulls)} bought={runPulls.filter((p) => p.spark != null)} onBuy={buy} onClose={() => setShopping(false)} />
      )}

      {session.slots.length > 0 && (
        <>
          <div className="slots">
            {session.slots.map((s) => {
              const p = pullInSlot(runPulls, s)
              const row = p && rows.find((r) => r.pull.id === p.id)
              const isActive = activeSlot && slotKey(activeSlot) === slotKey(s)
              const ghost = isActive ? preview : undefined
              const hasTag = !!row && !!(row.dupe.label || row.outcome)
              return (
                <div
                  key={slotKey(s)}
                  className={`slot ${isActive ? 'active' : ''} ${p ? 'filled' : ''} ${ghost ? 'preview' : ''}`}
                  // Keeps the cursor in the search box, so the preview is still there when the click lands.
                  onMouseDown={(e) => typing && e.preventDefault()}
                  onClick={(e) => {
                    if (ghost) void fill(ghost)
                    // The second half of a double-click would go back to the slot just filled.
                    else if (e.detail < 2) selectSlot(s, e)
                  }}
                >
                  <span className="slot-n">
                    {s.free != null ? `free ${s.free + 1}` : pullNumber(cfg, run, rows, s.n, runs)}
                    {ghost && p && ` · replaces ${shownName(cfg, p.name)}`}
                  </span>
                  {ghost ? (
                    <>
                      <span className={`pull-name ${pullClass(cfg, ghost.rarity, ghost.kind, kindsOf(t))}`}>
                        {shownName(cfg, ghost.name)}
                        <KindMark kind={ghost.kind} cfg={cfg} bannerKinds={kindsOf(t)} />
                      </span>
                      {/* Same height as before, so nothing below moves. */}
                      {hasTag && <span className="slot-tag">&nbsp;</span>}
                    </>
                  ) : p ? (
                    <>
                      <span className={`pull-name ${pullClass(cfg, p.rarity, p.kind, kindsOf(t))}`}>
                        {shownName(cfg, p.name)}
                        <KindMark kind={p.kind} cfg={cfg} bannerKinds={kindsOf(t)} />
                      </span>
                      {row && hasTag && (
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
                          selectSlot(s, e)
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
                {activeSlot.free != null ? `Free pull ${activeSlot.free + 1}` : `${t?.numberBy === 'banner' ? 'Pull' : 'Pity'} ${pullNumber(cfg, run, rows, activeSlot.n, runs)}`}: pick what you got. Leave slots you don't care about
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
              {possible && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={!session.anyItem}
                  className="switch only-valid"
                  // Keeps the cursor in the search box.
                  onMouseDown={(e) => typing && e.preventDefault()}
                  onClick={() => setSession({ ...session, anyItem: !session.anyItem })}
                >
                  <span className="track" aria-hidden="true" />
                  Only search what this banner can give
                </button>
              )}
              {/* Shortcuts: Enter takes the first result, Escape clears the text. Enter never adds an unknown name. */}
              <input
                ref={searchBox}
                placeholder="Something else? Type a name…"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                onFocus={() => setTyping(true)}
                onBlur={() => setTyping(false)}
                onKeyDown={(e) => {
                  if (e.nativeEvent.isComposing) return
                  if (e.key === 'Enter' && found[0]) void fill(found[0])
                  if (e.key === 'Escape') setSearch('')
                }}
              />
              {custom && (
                <div className="pick-list">
                  {found.map((i) => (
                    <button key={i.name} className={`pick ${i === preview ? 'chosen' : ''} ${pullClass(cfg, i.rarity, i.kind, kindsOf(t))}`} onClick={() => void fill(i)}>
                      {shownName(cfg, i.name)}
                      <KindMark kind={i.kind} cfg={cfg} bannerKinds={kindsOf(t)} /> <span className="muted small">{rarityName(cfg, i.rarity)}</span>
                    </button>
                  ))}
                  {valid && !found.length && <span className="hint">This banner can't give anything by that name. Turn off the switch above to search everything, or to add it yourself.</span>}
                  {!valid &&
                    !found.some((i) => i.name.toLowerCase() === custom.toLowerCase()) &&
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
