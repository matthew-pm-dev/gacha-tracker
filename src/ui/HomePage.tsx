import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState, type MouseEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { endingRows, inOrder, markSeen, openRows, type SeenRound } from '../calc/eventcards'
import { withCustom, type CustomEvent } from '../calc/customevents'
import { markEvent, withPins, withPlaces, type EventMark, type ShownEvent, type TaskPlaces } from '../calc/events'
import { currentRate, overallPerDay, RATE_PERIODS } from '../calc/overall'
import { type BankAmounts, groupPulls, plannedPulls } from '../calc/bank'
import { patchOn } from '../calc/patches'
import { purchaseAmounts } from '../calc/purchase'
import { daysLeftText, lastOfCategory, passLevel, subscriptionStatus, summarize } from '../calc/summary'
import { convertOverview, type SharedOverview } from '../calc/share'
import { db } from '../db/db'
import { getGameSetting, setGameSetting, setGlobalSetting, updateCustomEvents, updateGameSetting, useGlobalSetting } from '../db/settings'
import { GAMES } from '../games'
import { OVERVIEW_VIEWS, overviewView } from '../games/tabs'
import type { GameId } from '../games/types'
import { VERSIONS } from '../games/versions'
import { formatDate, todayISO } from '../lib/dates'
import { getRate } from '../lib/fx'
import { convert, CURRENCIES, type CurrencyCode, formatMoney, formatPercent, HOME_CURRENCY } from '../lib/money'
import { gameCard } from './artBackground'
import { CardArt } from './CardArt'
import { CardGraphics } from './CardGraphics'
import { CardSizeButton } from './CardSizeButton'
import { useNow, useToday } from './hooks'
import { EndingSoon, EventCard, UrgentEvents } from './OverviewEvents'
import { OverviewSnapshot } from './OverviewSnapshot'
import { ShareWindow } from './ShareDialog'
import { SortableCards } from './SortableCards'
import { TabBar } from './TabBar'
import { UndoBar } from './UndoBar'

const num = (n: number) => Math.round(n).toLocaleString('en-CA')
/** "Equipment pulls (and AstralOps)" → "equipment". */
const shortName = (groupName: string) => groupName.split(' (')[0].replace(/ pulls$/i, '').toLowerCase()

/** How long the undo bar stays. */
const TOAST_MS = 8000
/** After marking an event, the cards' links don't work for this long: the rows just moved, and a click meant for the next ✓ can land on one. */
const STRAY_CLICK_MS = 1500

export function HomePage() {
  const today = useToday()
  const now = useNow()
  const [params] = useSearchParams()
  const view = overviewView(params).id
  const order = useGlobalSetting('overviewOrder')
  const cardSize = useGlobalSetting('eventCardSize')
  const graphics = useGlobalSetting('cardGraphics')
  /** The event just marked, for the undo bar. */
  const [marked, setMarked] = useState<{ gameId: GameId; event: ShownEvent; mark: 'done' | 'ignored' } | null>(null)
  const markedAt = useRef(-Infinity)
  /** Buttons keep working, so events can be ticked off quickly. So does Enter (`detail` 0), which can't miss its row. */
  const stopStrayClick = (e: MouseEvent) => {
    if (e.detail && performance.now() - markedAt.current < STRAY_CLICK_MS && (e.target as Element).closest('a')) e.preventDefault()
  }
  const saveMark = async (gameId: GameId, event: ShownEvent, mark: 'done' | 'ignored' | null, undoes?: 'done' | 'ignored') => {
    // Hiding one of the user's own entries here takes it off the Overview; it isn't ignored on its tab.
    if (event.custom && (mark ?? undoes) === 'ignored') return updateCustomEvents(gameId, (all) => all.map((c) => (c.id === event.custom!.id ? { ...c, overview: mark ? false : event.custom!.overview } : c)))
    return setGameSetting(gameId, 'eventMarks', markEvent(await getGameSetting(gameId, 'eventMarks'), event, mark, Date.now()))
  }
  const purchases = useLiveQuery(() => db.purchases.toArray(), [])
  const customItems = useLiveQuery(() => db.customItems.toArray(), [])
  const customStart = useGlobalSetting('overallStartDate')
  const useStarted = useGlobalSetting('overallUseStarted')
  const rateDays = useGlobalSetting('overallRateDays')
  const [sharing, setSharing] = useState(false)
  // Currency the money is shown in. Not saved: every visit starts in the home currency.
  const [showIn, setShowIn] = useState<CurrencyCode>(HOME_CURRENCY)
  const [fx, setFx] = useState<{ cur: CurrencyCode; rate: number; date: string } | null>(null)
  const [fxError, setFxError] = useState('')
  useEffect(() => {
    if (showIn === HOME_CURRENCY) return
    let live = true
    getRate(todayISO(), HOME_CURRENCY, showIn).then(
      (r) => live && setFx({ cur: showIn, rate: r.rate, date: r.rateDate }),
      () => live && setFxError(`Couldn't get today's ${HOME_CURRENCY}→${showIn} rate (offline?). Showing ${HOME_CURRENCY}.`),
    )
    return () => {
      live = false
    }
  }, [showIn])
  const shown = showIn !== HOME_CURRENCY && fx?.cur === showIn ? fx : null
  /** Home-currency cents → display string in the chosen currency. */
  const money = (n: number) => (shown ? formatMoney(convert(n, HOME_CURRENCY, shown.cur, shown.rate), shown.cur) : formatMoney(n))
  // The game settings the cards use: start date (and whether per day uses it) and the pull bank.
  const gameSettings = useLiveQuery(async () => {
    const out: Record<string, Record<string, unknown>> = {}
    for (const r of await db.settings.where('key').startsWith('game.').toArray()) {
      const [, id, key] = r.key.split('.')
      ;(out[id] ??= {})[key] = r.value
    }
    return out
  }, [])
  if (!purchases || !customItems || !gameSettings) return null

  const stats = GAMES.filter((g) => g.available).map((game) => {
    const ps = purchases.filter((p) => p.gameId === game.id)
    const gs = gameSettings[game.id] ?? {}
    const startDate = (gs.startDate as string | null | undefined) ?? null
    const useStart = (gs.useStartDate as boolean | undefined) ?? true
    const t = summarize(game, ps, { startDate: useStart ? startDate : null, today }).totals
    const first = ps.reduce<string | null>((d, p) => (!d || p.date < d ? p.date : d), null)
    const last = ps.filter((p) => !p.paidWith).reduce<string | null>((d, p) => (!d || p.date > d ? p.date : d), null)
    const items = [...game.catalog, ...customItems.filter((i) => i.gameId === game.id)]
    const hasPass = items.some((c) => c.durationDays)
    const pass = hasPass && ps.length ? subscriptionStatus(ps, items, today) : null
    // Battle pass: the last one bought and the patch the app thinks is current.
    const bp = game.catalog.some((c) => c.category === 'battlepass') && ps.length ? lastOfCategory(ps, 'battlepass') : null
    const livePatch = patchOn(VERSIONS[game.id], today)
    // Pulls on hand, from what was typed in on the Pull savings tab.
    const bank = gs.bank as { amounts: BankAmounts; updatedAt: string | null; planned?: Record<string, boolean> } | undefined
    const groups = game.bank && bank?.updatedAt ? game.bank.groups.map((g) => groupPulls(g, bank.amounts)) : null
    // Convertible currency (HI3 Crystals, Origeometry) can go to any one group: shown once, as "up to".
    const pulls = groups && {
      at: bank!.updatedAt!,
      groups,
      extra: Math.max(0, ...groups.map((g) => g.extraPulls)),
      extraLabel: game.bank!.extraLabel ?? 'from converting',
      extraIsMain: !!game.bank!.extraIsMain,
      // Ticked next-banner pulls (Endfield bundle, Dossier) count toward the total shown.
      planned: plannedPulls(game.bank!, bank!.planned),
    }
    const dated = ps.map((p) => ({ date: p.date, spent: purchaseAmounts(game, p).spent }))
    const marks = (gs.eventMarks as EventMark[] | undefined) ?? []
    const eventsCfg = game.events && withCustom({ cfg: withPlaces(withPins(game.events, (gs.eventPins as string[] | undefined) ?? []), (gs.taskPlaces as TaskPlaces | undefined) ?? {}), versions: VERSIONS[game.id] }, (gs.customEvents as CustomEvent[] | undefined) ?? [], now)
    const events = eventsCfg ? openRows(eventsCfg, now, marks, VERSIONS[game.id]) : []
    const seen = (gs.eventsSeen as SeenRound[] | undefined) ?? []
    // Money purchases only: B-Chip spends aren't purchases of their own.
    return { game, marks, seen, eventsCfg, events, count: t.count, t, last, pass, bp, livePatch, pulls, dated, startDate, first }
  })
  const total = stats.reduce((a, s) => ({ spent: a.spent + s.t.spent, discount: a.discount + s.t.discount }), {
    spent: 0,
    discount: 0,
  })
  const overall = overallPerDay(
    stats.map((s) => ({ spent: s.t.spent, started: s.startDate, first: s.first })),
    customStart,
    useStarted,
    today,
  )
  const rate = currentRate(
    // Each game counts from its own start, the same way as the all-games line.
    stats.map((s) => ({
      start: overall.usingStarted ? ([s.startDate, s.first].filter((d): d is string => !!d).sort()[0] ?? null) : s.first,
      purchases: s.dated,
    })),
    rateDays,
    today,
  )

  // What the Share link carries: the money figures only (no passes, battle passes or pulls on hand).
  const base: SharedOverview | null = overall.start
    ? {
        v: 1,
        kind: 'overview',
        taken: today,
        spent: total.spent,
        saved: total.discount,
        perDay: [Math.round(overall.perDay), overall.days, overall.start],
        rate: [Math.round(rate.perDay), rateDays, rate.spent],
        games: stats
          .filter((s) => s.count)
          .map((s) => [s.game.id, s.t.spent, Math.round(s.t.spentPerDay), s.t.daysActive, s.t.currency, Math.round(s.t.pulls)]),
      }
    : null
  // Shared in the currency shown.
  const snapshot = base && shown ? convertOverview(base, shown.cur, shown.rate, shown.date) : base

  return (
    <section>
      <header className="page-head">
        <h1>Overview</h1>
        <TabBar current={view} role="navigation" aria-label="Overview views">
          {OVERVIEW_VIEWS.map((v) => (
            <Link key={v.id} to={v.to} replace className={v.id === view ? 'active' : undefined} aria-current={v.id === view ? 'page' : undefined}>
              {v.label}
            </Link>
          ))}
        </TabBar>
        <div className="head-actions" inert={view !== 'events'}>
          <CardSizeButton />
        </div>
        {snapshot && (
          // About spending only, but it keeps its space so nothing moves between views.
          <div className="head-actions" inert={view !== 'spending'}>
            <label className="show-in">
              Show in{' '}
              <select
                className="inline-select"
                value={showIn}
                onChange={(e) => {
                  setFxError('')
                  setShowIn(e.target.value as CurrencyCode)
                }}
              >
                {CURRENCIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => setSharing(true)} title="Share a read-only snapshot of your spending across all games">
              Share…
            </button>
          </div>
        )}
      </header>
      {sharing && snapshot && (
        <ShareWindow data={snapshot} fileName={`gacha-spending-${today}.png`} onClose={() => setSharing(false)}>
          <OverviewSnapshot data={snapshot} />
        </ShareWindow>
      )}
      {/* All views' texts share one spot, as tall as the tallest, so the cards stay put when switching. */}
      <div className="view-tops">
        <div inert={view !== 'spending'}>
          {fxError && <p className="error small">{fxError}</p>}
          {shown && (
            <p className="muted small">
              Shown in {shown.cur} at one rate: 1 {HOME_CURRENCY} = {shown.rate} {shown.cur} ({formatDate(shown.date)}). Goes back to{' '}
              {HOME_CURRENCY} next visit.
            </p>
          )}
          {overall.start && (
            <div className="overall">
              <p className="lead">
                {money(total.spent)} spent across all games, {money(total.discount)} saved.
              </p>
              <OverallPerDayLine overall={overall} money={money}>
                <p className="overall-perday">
                  <b>{money(Math.round(rate.perDay))} a day</b> lately, over the last{' '}
                  <select
                    className="inline-select"
                    aria-label="Period for the current rate"
                    value={rateDays}
                    onChange={(e) => setGlobalSetting('overallRateDays', Number(e.target.value))}
                  >
                    {RATE_PERIODS.map(([days, label]) => (
                      <option key={days} value={days}>
                        {label}
                      </option>
                    ))}
                  </select>{' '}
                  <span className="muted small">
                    ({money(rate.spent)} since {formatDate(rate.windowStart)}; a game picked up in that time counts from its start)
                  </span>
                </p>
              </OverallPerDayLine>
            </div>
          )}
        </div>
        <div inert={view !== 'events'}>
          <UrgentEvents games={stats.map((s) => ({ game: s.game, rows: s.events }))} now={now} />
        </div>
      </div>
      <CardGraphics graphics={graphics} onClickCapture={view === 'events' ? stopStrayClick : undefined}>
        <SortableCards
          onReorder={(ids) => void setGlobalSetting('overviewOrder', ids)}
          cards={inOrder(stats.map((s) => ({ ...s, id: s.game.id })), order).map(({ game, marks, seen, eventsCfg, events, count, t, last, pass, bp, livePatch, pulls }) => {
            if (view === 'events') {
              const onMark = (event: ShownEvent, mark: 'done' | 'ignored') => {
                markedAt.current = performance.now()
                void saveMark(game.id, event, mark)
                setMarked({ gameId: game.id, event, mark })
              }
              return { id: game.id, name: game.name, card: <EventCard key={cardSize.rows} game={game} events={eventsCfg} marks={marks} now={now} size={cardSize} art={graphics.on} onMark={onMark} seen={seen} onSeen={(event) => void updateGameSetting(game.id, 'eventsSeen', (all) => markSeen(all, event, Date.now()))} /> }
            }
            const ending = endingRows(events, now)
            const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!
            const hasPlayer = (pass && pass.expiresOn) || bp || pulls
            const card = (
              <Link to={`/game/${game.id}`} {...gameCard(game.id, graphics.on)}>
                {graphics.on && <CardArt />}
                <h2>{game.name}</h2>
                {count ? (
                  <>
                    <div className="card-head">
                      <b>{money(t.spent)}</b>
                      <span className="muted">{formatPercent(total.spent ? t.spent / total.spent : 0)} of all spending</span>
                    </div>
                    <dl className="card-stats">
                      <dt>Per day</dt>
                      <dd>
                        <span className="unit">{money(Math.round(t.spentPerDay))}</span> <small>· {num(t.daysActive)} days</small>
                      </dd>
                      <dt>{primary.name} bought</dt>
                      <dd>
                        <span className="unit">{num(t.currency)}</span> <small>· {num(t.pulls)} pulls</small>
                      </dd>
                    </dl>
                  </>
                ) : (
                  <span className="muted">No purchases yet</span>
                )}
                {ending.length > 0 && <EndingSoon rows={ending} now={now} />}
                {hasPlayer && (
                  <dl className="card-stats player">
                    {pass && pass.expiresOn && (
                      <>
                        <dt>Monthly pass</dt>
                        <dd className={`pass ${passLevel(pass.daysLeft)}`}>
                          {pass.daysLeft > 0 ? daysLeftText(pass.daysLeft) : 'ran out'}
                        </dd>
                      </>
                    )}
                    {bp && (
                      <>
                        <dt>Battle pass</dt>
                        {livePatch && bp.patch === livePatch ? (
                          <dd>
                            <span className="value ok">✓ bought for v{bp.patch}</span>
                          </dd>
                        ) : livePatch ? (
                          <dd className="warn">
                            <span className="value">not bought for v{livePatch}</span>
                            <small>last bought: {bp.patch ? `v${bp.patch}` : formatDate(bp.date)}</small>
                          </dd>
                        ) : (
                          <dd>last {bp.patch ? `v${bp.patch}` : formatDate(bp.date)}</dd>
                        )}
                      </>
                    )}
                    {pulls && (
                      <>
                        <dt>Pulls on hand</dt>
                        {pulls.extraIsMain ? (
                          // HI3: Crystals are the pulls; supply cards are the occasional extras.
                          <dd>
                            <span className="value">
                              {num(pulls.extra)} {pulls.extraLabel}
                            </span>
                            <small>as of {formatDate(pulls.at)}</small>
                          </dd>
                        ) : (
                        <dd>
                          {/* One unbreakable piece per kind of pull, so a long line wraps between them. */}
                          {pulls.groups.map((g, i) => (
                            <span key={g.group.id}>
                              {i > 0 && ' · '}
                              <span className="value">
                                {num(g.rawPulls + (pulls.planned[g.group.id] ?? 0))}
                                {pulls.groups.length > 1 && ` ${shortName(g.group.name)}`}
                              </span>
                            </span>
                          ))}
                          {Object.values(pulls.planned).some((n) => n > 0) && (
                            <small>incl. {num(Object.values(pulls.planned).reduce((x, y) => x + y, 0))} for the next banner</small>
                          )}
                          {pulls.extra > 0 && (
                            <small>
                              + up to {num(pulls.extra)} {pulls.extraLabel}
                            </small>
                          )}
                          <small>as of {formatDate(pulls.at)}</small>
                        </dd>
                        )}
                        {pulls.extraIsMain && (
                          // Across the whole card: too long for the value column. Wraps between the kinds of card.
                          <dd className="wide">
                            {pulls.groups.map((g, i) => (
                              <span key={g.group.id}>
                                {i > 0 && ' '}
                                <small>
                                  {i === 0 ? '+ ' : '· '}
                                  {num(g.rawPulls)} {shortName(g.group.name)}
                                  {i === pulls.groups.length - 1 && ' cards'}
                                </small>
                              </span>
                            ))}
                          </dd>
                        )}
                      </>
                    )}
                  </dl>
                )}
                {count > 0 && (
                  <span className="muted small">
                    Playing since {t.startDate && formatDate(t.startDate)} · {count} purchases · last {last && formatDate(last)}
                  </span>
                )}
              </Link>
            )
            return { id: game.id, name: game.name, card }
          })}
        />
      </CardGraphics>
      {order.length > 0 && (
        <button type="button" className="link small reset-order" onClick={() => void setGlobalSetting('overviewOrder', [])}>
          Reset card order
        </button>
      )}
      {marked && (
        <UndoBar change={marked} ms={TOAST_MS} onClose={() => setMarked(null)}>
          <span>
            {marked.mark === 'done' ? 'Done' : marked.event.custom ? 'Off the Overview' : 'Hidden'}:{' '}
            <b>
              {marked.event.shopOnly && 'Shop: '}
              {marked.event.cardName ?? marked.event.name}
            </b>
          </span>
          <button
            className="link"
            onClick={() => {
              void saveMark(marked.gameId, marked.event, null, marked.mark)
              setMarked(null)
            }}
          >
            Undo
          </button>
        </UndoBar>
      )}
    </section>
  )
}

/** All-games spend per day, counted from when the user started playing gacha or their first purchase. */
function OverallPerDayLine({
  overall,
  money,
  children,
}: {
  overall: ReturnType<typeof overallPerDay>
  money: (n: number) => string
  children: React.ReactNode
}) {
  const [editing, setEditing] = useState(false)
  if (!overall.start) return null
  const dateInput = (
    <input
      type="date"
      aria-label="Started playing gacha"
      defaultValue={overall.started ?? ''}
      max={todayISO()}
      autoFocus
      onBlur={(e) => {
        if (e.target.value) {
          void setGlobalSetting('overallStartDate', e.target.value)
          void setGlobalSetting('overallUseStarted', true)
        }
        setEditing(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') setEditing(false)
      }}
    />
  )
  return (
    <>
      {/* On one line when there's room: every line here pushes the cards down in all views. */}
      <div className="perday-line">
        <p className="overall-perday">
          <b>{money(Math.round(overall.perDay))} a day</b> across all games over {num(overall.days)} days, since{' '}
          {formatDate(overall.start)}
        </p>
        {!overall.started ? (
          <p className="start-choice muted small">
            Per day counts from your first purchase{overall.firstPurchase && ` (${formatDate(overall.firstPurchase)})`}.{' '}
            {editing ? (
              <>Started playing gacha on {dateInput}</>
            ) : (
              <button type="button" className="link" onClick={() => setEditing(true)}>
                Set when you started playing
              </button>
            )}
          </p>
        ) : (
          <p className="start-choice muted small">
            Per day counts from{' '}
            <span className="toggle" role="group" aria-label="Per day counts from">
              <button
                type="button"
                className={overall.usingStarted ? 'on' : ''}
                title={overall.custom ? 'Your own date' : 'The earliest started-playing date of any game'}
                onClick={() => void setGlobalSetting('overallUseStarted', true)}
              >
                when you started playing ({formatDate(overall.started)})
              </button>
              <button type="button" className={overall.usingStarted ? '' : 'on'} onClick={() => void setGlobalSetting('overallUseStarted', false)}>
                your first purchase{overall.firstPurchase && ` (${formatDate(overall.firstPurchase)})`}
              </button>
            </span>{' '}
            {editing ? (
              dateInput
            ) : (
              <button type="button" className="link" onClick={() => setEditing(true)}>
                Change start date
              </button>
            )}
            {overall.custom && (
              <>
                {' · '}
                <button type="button" className="link" onClick={() => void setGlobalSetting('overallStartDate', null)}>
                  Use the games’ dates
                </button>
              </>
            )}
          </p>
        )}
      </div>
      {children}
    </>
  )
}
