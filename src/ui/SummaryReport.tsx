// The numbers and tables of a spend summary, drawn from a SharedSummary. Used by the
// Summary tab (from the user's own data) and by shared snapshot links, so both look the same.
import { bucket, type SharedSummary } from '../calc/share'
import type { Bucket } from '../calc/summary'
import { CATEGORY_LABELS, CATEGORY_ORDER, type GameConfig } from '../games/types'
import { formatDate, formatMonth } from '../lib/dates'
import { formatMoney, formatPercent } from '../lib/money'

const num = (n: number) => Math.round(n).toLocaleString('en-CA')

function Pct({ b }: { b: Bucket }) {
  return <>{b.list > 0 ? formatPercent(b.discount / b.list) : '—'}</>
}

export function ReportKpis({ game, data }: { game: GameConfig; data: SharedSummary }) {
  const t = data.totals
  const total = bucket(t.b)
  const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!
  return (
    <div className="kpis">
      <div className="kpi">
        <span>Total spent</span>
        <b>{formatMoney(total.spent)}</b>
        <small>{total.count} purchases</small>
      </div>
      <div className="kpi good">
        <span>Saved</span>
        <b>{formatMoney(total.discount)}</b>
        <small>{formatPercent(total.list > 0 ? total.discount / total.list : 0)} off list price</small>
      </div>
      <div className="kpi">
        <span>{primary.name} bought</span>
        <b>{num(total.currency)}</b>
        <small>{num(t.pulls)} pulls</small>
      </div>
      <div className="kpi">
        <span>Cost per pull</span>
        <b>{formatMoney(t.pulls > 0 ? Math.round(t.pullSpent / t.pulls) : 0)}</b>
        <small>paid currency only</small>
      </div>
      {Object.entries(t.other).map(([id, [n, spent]]) => {
        const c = game.currencies.find((x) => x.id === id)
        return (
          <div className="kpi" key={id}>
            <span>{c?.name ?? id} bought</span>
            <b>{num(n)}</b>
            <small>
              {data.ingame?.[id] && (
                <>
                  {num(data.ingame[id].t[1])} spent in game · {num(n - data.ingame[id].t[1])} left
                  <br />
                </>
              )}
              {c?.pullCost ? `${num(n / c.pullCost)} pulls` : 'not counted as pulls'}
              {spent > 0 && n > 0 && c?.pullCost && <> · {formatMoney(Math.round((spent / n) * c.pullCost))} per pull</>}
            </small>
          </div>
        )
      })}
      <div className="kpi">
        <span>Per day</span>
        <b>{formatMoney(t.perDay)}</b>
        <small>
          {num(t.currencyPerDay)} {primary.name} · {t.days} days
          {t.start && ` since ${formatDate(t.start)}`}
        </small>
      </div>
    </div>
  )
}

export function ReportTables({ game, data }: { game: GameConfig; data: SharedSummary }) {
  const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!
  const total = bucket(data.totals.b)
  const maxMonth = Math.max(...(data.months ?? []).map((m) => m[2]), 1)
  return (
    <>
      {data.items && data.cats && (
        <>
          <h3>By item</h3>
          <div className="wide">
            <table className="data">
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="n">Bought</th>
                  <th className="n">Spent</th>
                  <th className="n">List</th>
                  <th className="n">Saved</th>
                  <th className="n">% off</th>
                  <th className="n">{primary.name}</th>
                </tr>
              </thead>
              {CATEGORY_ORDER.map((cat) => {
                const c = data.cats!.find((x) => x[0] === cat)
                if (!c) return null
                const sub = bucket(c.slice(1) as number[])
                const rows = data.items!.filter((i) => i[1] === cat)
                return (
                  <tbody key={cat}>
                    <tr className="group">
                      <td>{CATEGORY_LABELS[cat]}</td>
                      <td className="n">{sub.count || ''}</td>
                      <td className="n">{formatMoney(sub.spent)}</td>
                      <td className="n">{formatMoney(sub.list)}</td>
                      <td className="n">{formatMoney(sub.discount)}</td>
                      <td className="n">
                        <Pct b={sub} />
                      </td>
                      <td className="n">{num(sub.currency)}</td>
                    </tr>
                    {rows.map(([name, , doubles, ...t], i) => {
                      const r = bucket(t)
                      return (
                        <tr key={i}>
                          <td className="indent">
                            {name}
                            {doubles > 0 && <span className="tag">{doubles > 1 ? `${doubles}× double` : 'double'}</span>}
                          </td>
                          <td className="n">{r.count}</td>
                          <td className="n">{formatMoney(r.spent)}</td>
                          <td className="n">{formatMoney(r.list)}</td>
                          <td className="n">{formatMoney(r.discount)}</td>
                          <td className="n">
                            <Pct b={r} />
                          </td>
                          <td className="n">{num(r.currency)}</td>
                        </tr>
                      )
                    })}
                    {cat === 'other' && rows.length === 0 && (
                      <tr>
                        <td className="indent muted">Web-shop bonuses</td>
                        <td colSpan={5} />
                        <td className="n">{num(sub.currency)}</td>
                      </tr>
                    )}
                  </tbody>
                )
              })}
              <tfoot>
                <tr>
                  <td>Total</td>
                  <td />
                  <td className="n">{formatMoney(total.spent)}</td>
                  <td className="n">{formatMoney(total.list)}</td>
                  <td className="n">{formatMoney(total.discount)}</td>
                  <td className="n">
                    <Pct b={total} />
                  </td>
                  <td className="n">{num(total.currency)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
          {data.totals.gifts > 0 && (
            <p className="hint">
              Includes {data.totals.gifts} gift{data.totals.gifts > 1 ? 's' : ''}: currency counted, no spend.
            </p>
          )}
        </>
      )}

      {data.ingame &&
        Object.entries(data.ingame).map(([id, g]) => {
          const name = game.currencies.find((c) => c.id === id)?.name ?? id
          const held = g.t[0] - g.t[1]
          return (
            <section key={id}>
              <h3>Bought with {name}s</h3>
              <p className={held < 0 ? 'error' : ''}>
                <b>{num(held)}</b> {name}s on hand
                <span className="muted small">
                  {' '}
                  · {num(g.t[0])} bought − {num(g.t[1])} spent
                </span>
              </p>
              {g.items.length > 0 && (
                <div className="wide">
                  <table className="data">
                    <thead>
                      <tr>
                        <th>Item</th>
                        <th className="n">Bought</th>
                        <th className="n">{name}s</th>
                        <th className="n" title={`At the average price you paid for ${name}s`}>
                          ≈ Cost
                        </th>
                        <th className="n">{primary.name}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.items.map(([itemName, , count, spent, est, cur], i) => (
                        <tr key={i}>
                          <td>{itemName}</td>
                          <td className="n">{count}</td>
                          <td className="n">{num(spent)}</td>
                          <td className="n">{formatMoney(est)}</td>
                          <td className="n">{cur ? num(cur) : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr>
                        <td>Total</td>
                        <td />
                        <td className="n">{num(g.t[1])}</td>
                        <td className="n">{formatMoney(g.t[2])}</td>
                        <td className="n">{g.t[3] ? num(g.t[3]) : '—'}</td>
                      </tr>
                    </tfoot>
                  </table>
                </div>
              )}
              {g.items.length > 0 && (
                <p className="hint">Already part of the money spent above (it was counted when the {name}s were bought).</p>
              )}
            </section>
          )
        })}

      {(data.channels || data.patches) && (
        <div className="two-col">
          {data.channels && (
            <section>
              <h3>By channel</h3>
              <div className="wide">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Channel</th>
                      <th className="n">Orders</th>
                      <th className="n">Spent</th>
                      <th className="n">Saved</th>
                      <th className="n">% off</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.channels.map(([name, ...t], i) => {
                      const b = bucket(t)
                      return (
                        <tr key={i}>
                          <td>{name}</td>
                          <td className="n">{b.count}</td>
                          <td className="n">{formatMoney(b.spent)}</td>
                          <td className="n">{formatMoney(b.discount)}</td>
                          <td className="n">
                            <Pct b={b} />
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
          {data.patches && (
            <section>
              <h3>By patch</h3>
              <div className="wide">
                <table className="data">
                  <thead>
                    <tr>
                      <th>Patch</th>
                      <th className="n">Spent</th>
                      <th className="n">Saved</th>
                      <th className="n">{primary.name}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.patches.map(([patch, ...t]) => {
                      const b = bucket(t)
                      return (
                        <tr key={patch}>
                          <td>{patch}</td>
                          <td className="n">{formatMoney(b.spent)}</td>
                          <td className="n">{formatMoney(b.discount)}</td>
                          <td className="n">{num(b.currency)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          )}
        </div>
      )}

      {data.months && (
        <>
          <h3>By month</h3>
          <div className="wide">
            <table className="data months">
              <tbody>
                {data.months.map(([m, ...t]) => {
                  const b = bucket(t)
                  return (
                    <tr key={m}>
                      <td>{formatMonth(m)}</td>
                      <td className="bar-cell">
                        <div className="bar" style={{ width: `${(b.spent / maxMonth) * 100}%` }} />
                      </td>
                      <td className="n">{formatMoney(b.spent)}</td>
                      <td className="n muted">saved {formatMoney(b.discount)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </>
  )
}
