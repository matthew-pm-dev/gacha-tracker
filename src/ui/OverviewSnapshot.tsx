import { RATE_PERIODS } from '../calc/overall'
import type { SharedOverview } from '../calc/share'
import { getGame } from '../games'
import { formatDate } from '../lib/dates'
import { formatMoney, formatPercent, HOME_CURRENCY } from '../lib/money'

const num = (n: number) => Math.round(n).toLocaleString('en-CA')

/** Read-only Overview snapshot: all-games totals and each game's money figures. */
export function OverviewSnapshot({ data }: { data: SharedOverview }) {
  const [perDay, days, start] = data.perDay
  const [ratePerDay, rateDays, rateSpent] = data.rate
  const cur = data.fx?.[0] ?? HOME_CURRENCY
  const money = (n: number) => formatMoney(n, cur)
  return (
    <div className="summary shared">
      <header className="shared-head">
        <h1>Gacha spending</h1>
        <span className="muted">
          Snapshot from {formatDate(data.taken)} · read-only
          {data.fx && ` · in ${data.fx[0]} (1 ${HOME_CURRENCY} = ${data.fx[1]} ${data.fx[0]})`}
        </span>
      </header>
      <div className="overall">
        <p className="lead">
          {money(data.spent)} spent across all games, {money(data.saved)} saved.
        </p>
        <p className="overall-perday">
          <b>{money(perDay)} a day</b> across all games over {num(days)} days, since {formatDate(start)}
        </p>
        <p className="overall-perday">
          <b>{money(ratePerDay)} a day</b> lately{' '}
          <span className="muted small">
            ({money(rateSpent)} over the last {rateLabel(rateDays)})
          </span>
        </p>
      </div>
      <div className="game-cards">
        {data.games.map(([id, spent, gamePerDay, gameDays, currency, pulls]) => {
          const game = getGame(id)
          if (!game) return null
          const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!
          return (
            <div key={id} className="game-card">
              <h2>{game.name}</h2>
              <div className="card-head">
                <b>{money(spent)}</b>
                <span className="muted">{formatPercent(data.spent ? spent / data.spent : 0)} of all spending</span>
              </div>
              <dl className="card-stats">
                <dt>Per day</dt>
                <dd>
                  {money(gamePerDay)}
                  <small> · {num(gameDays)} days</small>
                </dd>
                <dt>{primary.name} bought</dt>
                <dd>
                  {num(currency)}
                  <small> · {num(pulls)} pulls</small>
                </dd>
              </dl>
            </div>
          )
        })}
      </div>
    </div>
  )
}

const rateLabel = (days: number) => RATE_PERIODS.find(([d]) => d === days)?.[1] ?? `${days} days`
