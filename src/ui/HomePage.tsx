import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { subscriptionStatus, summarize } from '../calc/summary'
import { db } from '../db/db'
import { GAMES } from '../games'
import { formatDate, todayISO } from '../lib/dates'
import { formatMoney, formatPercent } from '../lib/money'

const num = (n: number) => Math.round(n).toLocaleString('en-CA')

export function HomePage() {
  const purchases = useLiveQuery(() => db.purchases.toArray(), [])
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
    return { game, count: t.count, t, last, pass, primary }
  })
  const total = stats.reduce((a, s) => ({ spent: a.spent + s.t.spent, discount: a.discount + s.t.discount }), {
    spent: 0,
    discount: 0,
  })

  return (
    <section>
      <h1>Overview</h1>
      {purchases.length > 0 && (
        <p className="lead">
          {formatMoney(total.spent)} spent across all games, {formatMoney(total.discount)} saved.
        </p>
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
