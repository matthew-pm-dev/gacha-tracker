import { useLiveQuery } from 'dexie-react-hooks'
import { Link } from 'react-router-dom'
import { purchaseAmounts } from '../calc/purchase'
import { db } from '../db/db'
import { GAMES } from '../games'
import { formatDate } from '../lib/dates'
import { formatMoney, formatPercent } from '../lib/money'

export function HomePage() {
  const purchases = useLiveQuery(() => db.purchases.toArray(), [])
  if (!purchases) return null

  const stats = GAMES.filter((g) => g.available).map((game) => {
    const ps = purchases.filter((p) => p.gameId === game.id)
    let spent = 0
    let list = 0
    let discount = 0
    for (const p of ps) {
      const a = purchaseAmounts(game, p)
      spent += a.spent
      list += a.list
      discount += a.discount
    }
    const last = ps.reduce<string | null>((d, p) => (!d || p.date > d ? p.date : d), null)
    return { game, count: ps.length, spent, list, discount, last }
  })
  const total = stats.reduce((t, s) => ({ spent: t.spent + s.spent, discount: t.discount + s.discount }), {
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
        {stats.map((s) => (
          <Link key={s.game.id} to={`/game/${s.game.id}`} className="game-card">
            <h2>{s.game.name}</h2>
            {s.count ? (
              <>
                <b>{formatMoney(s.spent)}</b>
                <span>
                  saved {formatMoney(s.discount)} ({formatPercent(s.list ? s.discount / s.list : 0)})
                </span>
                <span className="muted">
                  {s.count} purchases · last {formatDate(s.last!)}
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
