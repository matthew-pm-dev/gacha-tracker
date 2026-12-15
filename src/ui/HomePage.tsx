import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { currentRate, overallPerDay } from '../calc/overall'
import { purchaseAmounts } from '../calc/purchase'
import { subscriptionStatus, summarize } from '../calc/summary'
import { db } from '../db/db'
import { setGlobalSetting, useGlobalSetting } from '../db/settings'
import { GAMES } from '../games'
import { formatDate, todayISO } from '../lib/dates'
import { formatMoney, formatPercent } from '../lib/money'

const num = (n: number) => Math.round(n).toLocaleString('en-CA')

const RATE_PERIODS: [number, string][] = [
  [30, '1 month'],
  [91, '3 months'],
  [182, '6 months'],
  [365, '1 year'],
]

export function HomePage() {
  const purchases = useLiveQuery(() => db.purchases.toArray(), [])
  const customStart = useGlobalSetting('overallStartDate')
  const rateDays = useGlobalSetting('overallRateDays')
  // Each game's "started playing" date (Prices & settings), so days active match its Summary.
  const starts = useLiveQuery(
    async () =>
      Object.fromEntries(
        (await db.settings.where('key').startsWith('game.').toArray())
          .filter((r) => r.key.endsWith('.startDate'))
          .map((r) => [r.key.split('.')[1], r.value as string | null]),
      ),
    [],
  )
  if (!purchases || !starts) return null

  const today = todayISO()
  const stats = GAMES.filter((g) => g.available).map((game) => {
    const ps = purchases.filter((p) => p.gameId === game.id)
    const t = summarize(game, ps, { startDate: starts[game.id] ?? null, today }).totals
    const last = ps.filter((p) => !p.paidWith).reduce<string | null>((d, p) => (!d || p.date > d ? p.date : d), null)
    const hasPass = game.catalog.some((c) => c.durationDays)
    const pass = hasPass && ps.length ? subscriptionStatus(ps, game.catalog, today) : null
    const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!
    // Money purchases only: B-Chip spends aren't purchases of their own.
    const dated = ps.map((p) => ({ date: p.date, spent: purchaseAmounts(game, p).spent }))
    return { game, count: t.count, t, last, pass, primary, dated }
  })
  const total = stats.reduce((a, s) => ({ spent: a.spent + s.t.spent, discount: a.discount + s.t.discount }), {
    spent: 0,
    discount: 0,
  })
  const overall = overallPerDay(
    stats.map((s) => ({ spent: s.t.spent, start: s.count ? s.t.startDate : null })),
    customStart,
    today,
  )
  const rate = currentRate(
    stats.map((s) => ({ start: s.count ? s.t.startDate : null, purchases: s.dated })),
    rateDays,
    today,
  )

  return (
    <section>
      <h1>Overview</h1>
      {purchases.length > 0 && (
        <div className="overall">
          <p className="lead">
            {formatMoney(total.spent)} spent across all games, {formatMoney(total.discount)} saved.
          </p>
          <OverallPerDayLine overall={overall} />
          <p className="overall-perday">
            <b>{formatMoney(Math.round(rate.perDay))} a day</b> lately, over the last{' '}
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
              ({formatMoney(rate.spent)} since {formatDate(rate.windowStart)}; a game picked up in that time counts from its start)
            </span>
          </p>
        </div>
      )}
      <div className="game-cards">
        {stats.map(({ game, count, t, last, pass, primary }) => (
          <Link key={game.id} to={`/game/${game.id}`} className="game-card">
            <h2>{game.name}</h2>
            {count ? (
              <>
                <div className="card-head">
                  <b>{formatMoney(t.spent)}</b>
                  <span className="muted">{formatPercent(total.spent ? t.spent / total.spent : 0)} of all spending</span>
                </div>
                <dl className="card-stats">
                  <dt>Per day</dt>
                  <dd>
                    {formatMoney(Math.round(t.spentPerDay))}
                    <small> · {num(t.daysActive)} days</small>
                  </dd>
                  <dt>{primary.name} bought</dt>
                  <dd>
                    {num(t.currency)}
                    <small> · {num(t.pulls)} pulls</small>
                  </dd>
                  <dt>Cost per pull</dt>
                  <dd>{t.pulls ? formatMoney(Math.round(t.costPerPull)) : '—'}</dd>
                  <dt>Saved</dt>
                  <dd>
                    {formatMoney(t.discount)}
                    <small> · {formatPercent(t.discountRate)}</small>
                  </dd>
                  {pass && pass.expiresOn && (
                    <>
                      <dt>Monthly pass</dt>
                      <dd className={pass.daysLeft <= 5 ? 'warn' : ''}>
                        {pass.daysLeft > 0 ? `${pass.daysLeft} days left` : 'ran out'}
                      </dd>
                    </>
                  )}
                </dl>
                <span className="muted small">
                  Playing since {t.startDate && formatDate(t.startDate)} · {count} purchases · last {last && formatDate(last)}
                </span>
              </>
            ) : (
              <span className="muted">No purchases yet</span>
            )}
          </Link>
        ))}
      </div>
    </section>
  )
}

/** All-games spend per day, with the user's own "first played a gacha" date. */
function OverallPerDayLine({ overall }: { overall: ReturnType<typeof overallPerDay> }) {
  const [editing, setEditing] = useState(false)
  if (!overall.start) return null
  const save = async (v: string | null) => {
    await setGlobalSetting('overallStartDate', v)
    setEditing(false)
  }
  return (
    <p className="overall-perday">
      <b>{formatMoney(Math.round(overall.perDay))} a day</b> across all games over {num(overall.days)} days, since{' '}
      {editing ? (
        <input
          type="date"
          aria-label="First played a gacha"
          defaultValue={overall.start}
          max={todayISO()}
          autoFocus
          onBlur={(e) => (e.target.value ? save(e.target.value) : setEditing(false))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur()
            if (e.key === 'Escape') setEditing(false)
          }}
        />
      ) : (
        <>
          {formatDate(overall.start)}{' '}
          <span className="muted small">
            ({overall.custom ? 'when you first played a gacha' : 'your first purchase or start date in any game'})
          </span>{' '}
          <button type="button" className="link" onClick={() => setEditing(true)}>
            {overall.custom ? 'Change' : 'Set when you first played'}
          </button>
          {overall.custom && overall.defaultStart && (
            <>
              {' · '}
              <button type="button" className="link" onClick={() => save(null)}>
                Use {formatDate(overall.defaultStart)} instead
              </button>
            </>
          )}
        </>
      )}
    </p>
  )
}
