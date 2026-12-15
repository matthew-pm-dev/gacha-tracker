import { useState } from 'react'
import { useMemo } from 'react'
import type { ResolvedItem } from '../calc/items'
import { channelKey, channelLabel } from '../calc/channels'
import { patchOn, versionIndex, type VersionList } from '../calc/patches'
import { VERSIONS } from '../games/versions'
import { grantsValue, purchaseAmounts, taxedPrice } from '../calc/purchase'
import { type Bucket, doubleStatus, lastOfCategory, subscriptionStatus, summarize } from '../calc/summary'
import { setGameSetting, useGameSettings, useGlobalSetting } from '../db/settings'
import type { Purchase } from '../db/types'
import { CATEGORY_LABELS, CATEGORY_ORDER, type GameConfig } from '../games/types'
import { formatDate, formatMonth, todayISO } from '../lib/dates'
import { formatMoney, formatPercent } from '../lib/money'

interface Props {
  game: GameConfig
  items: ResolvedItem[]
  purchases: Purchase[]
  onAdd: () => void
  onEdit: (p: Purchase) => void
}

const num = (n: number) => Math.round(n).toLocaleString('en-CA')

/** Sort patch versions like 3.10 > 3.9 > 3.3 > 2.10. */
/** Newest first: by position in the game's version list, else by number. */
function comparePatch(versions: VersionList | undefined, a: string, b: string): number {
  const ia = versionIndex(versions, a)
  const ib = versionIndex(versions, b)
  if (ia >= 0 && ib >= 0) return ib - ia
  return compareNumbers(a, b)
}

function compareNumbers(a: string, b: string): number {
  const pa = a.split('.').map(Number)
  const pb = b.split('.').map(Number)
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pb[i] ?? 0) - (pa[i] ?? 0)
    if (d) return Number.isNaN(d) ? b.localeCompare(a) : d
  }
  return 0
}

function Pct({ b }: { b: Bucket }) {
  return <>{b.list > 0 ? formatPercent(b.discount / b.list) : '—'}</>
}

export function SummaryView({ game, items, purchases, onAdd, onEdit }: Props) {
  const customChannels = useGlobalSetting('customChannels')
  const settings = useGameSettings(game.id)
  const today = todayISO()
  const [fixingDoubles, setFixingDoubles] = useState(false)
  const s = useMemo(
    () => summarize(game, purchases, { startDate: settings.startDate, today }),
    [game, purchases, settings.startDate, today],
  )
  const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!

  if (purchases.length === 0) {
    return (
      <div className="empty">
        <p>No purchases logged for {game.name} yet.</p>
        <button className="primary" onClick={onAdd}>
          Add your first purchase
        </button>
      </div>
    )
  }

  const sub = subscriptionStatus(purchases, items, today)
  const subItem = items.find((i) => i.category === 'subscription' && i.durationDays)
  const bp = lastOfCategory(purchases, 'battlepass')
  const livePatch = patchOn(VERSIONS[game.id], today)
  const doubles = doubleStatus(purchases, items, settings.doubleResetDate, settings.doubleOverrides)
  const open = doubles.filter((d) => !d.usedOn)
  const openCost = open.reduce((sum, d) => sum + taxedPrice(d.item.price, game, settings.salesTaxRate), 0)
  const openCurrency = open.reduce((sum, d) => sum + grantsValue(game, d.item.firstTimeGrants!), 0)
  const channelName = (key: string) => channelLabel(game, customChannels, key)
  const recent = [...purchases]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)
  const maxMonth = Math.max(...[...s.byMonth.values()].map((b) => b.spent), 1)

  return (
    <div className="summary">
      <div className="kpis">
        <div className="kpi">
          <span>Total spent</span>
          <b>{formatMoney(s.totals.spent)}</b>
          <small>{s.totals.count} purchases</small>
        </div>
        <div className="kpi good">
          <span>Saved</span>
          <b>{formatMoney(s.totals.discount)}</b>
          <small>{formatPercent(s.totals.discountRate)} off list price</small>
        </div>
        <div className="kpi">
          <span>{primary.name} bought</span>
          <b>{num(s.totals.currency)}</b>
          <small>{num(s.totals.pulls)} pulls</small>
        </div>
        <div className="kpi">
          <span>Cost per pull</span>
          <b>{formatMoney(Math.round(s.totals.costPerPull))}</b>
          <small>paid currency only</small>
        </div>
        {Object.entries(s.totals.otherCurrencies).map(([id, n]) => {
          const c = game.currencies.find((x) => x.id === id)
          const spent = s.totals.otherSpent[id] ?? 0
          return (
            <div className="kpi" key={id}>
              <span>{c?.name ?? id} bought</span>
              <b>{num(n)}</b>
              <small>
                {c?.pullCost
                  ? `${num(n / c.pullCost)} pulls`
                  : 'not counted as pulls'}
                {spent > 0 && n > 0 && c?.pullCost && <> · {formatMoney(Math.round((spent / n) * c.pullCost))} per pull</>}
              </small>
            </div>
          )
        })}
        <div className="kpi">
          <span>Per day</span>
          <b>{formatMoney(Math.round(s.totals.spentPerDay))}</b>
          <small>
            {num(s.totals.currencyPerDay)} {primary.name} · {s.totals.daysActive} days
            {s.totals.startDate && ` since ${formatDate(s.totals.startDate)}`}
          </small>
        </div>
      </div>

      <div className="reminders">
        {subItem && sub.expiresOn && (
          <div className={`reminder ${sub.daysLeft <= 5 ? 'warn' : ''}`}>
            <b>{subItem.name}</b>
            {sub.daysLeft > 0
              ? ` · ${sub.daysLeft} days left (runs out ${formatDate(sub.expiresOn)})`
              : ` · ran out ${formatDate(sub.expiresOn)}`}
          </div>
        )}
        {bp && (
          <div className="reminder">
            <b>Last battle pass</b> · {bp.name}{' '}
            {bp.patch ? (
              <>
                for <b>v{bp.patch}</b>
              </>
            ) : (
              <span className="muted">(no patch entered)</span>
            )}
            <span className="muted"> · bought {formatDate(bp.date)}</span>
            {livePatch && bp.patch !== livePatch && <> · not bought yet for v{livePatch}</>}
          </div>
        )}
        {doubles.length > 0 && (
          <div className="reminder">
            <b>First-time doubles</b> · {open.length} of {doubles.length} available
            {open.length > 0 &&
              ` (${formatMoney(openCost)} for ${num(openCurrency)} ${primary.name}, ${num(openCurrency / game.pullCost)} pulls)`}
            <div className="chips">
              {doubles.map((d) => {
                const price = formatMoney(taxedPrice(d.item.price, game, settings.salesTaxRate))
                const title = `${d.usedOn ? `Used ${formatDate(d.usedOn)}` : 'Available'}${d.manual ? ' (marked by hand)' : ''}`
                const cls = `chip ${d.usedOn ? 'used' : 'open'}${d.manual ? ' manual' : ''}`
                return fixingDoubles ? (
                  <button
                    key={d.item.id}
                    className={cls}
                    title={`${title}. Click to mark it ${d.usedOn ? 'available' : 'used'}.`}
                    onClick={() =>
                      void setGameSetting(game.id, 'doubleOverrides', {
                        ...settings.doubleOverrides,
                        [d.item.id]: { available: !!d.usedOn, at: new Date().toISOString() },
                      })
                    }
                  >
                    {price}
                  </button>
                ) : (
                  <span key={d.item.id} className={cls} title={title}>
                    {price}
                  </span>
                )
              })}
            </div>
            <small className="muted">
              {fixingDoubles ? (
                <>
                  Click a price to switch it between available and used.{' '}
                  <button className="link" onClick={() => setFixingDoubles(false)}>
                    Done
                  </button>
                </>
              ) : (
                <>
                  {settings.doubleResetDate ? `Last reset ${formatDate(settings.doubleResetDate)} · ` : ''}
                  <button
                    className="link"
                    onClick={() => {
                      if (confirm(`Mark all first-time doubles as available again from today (${formatDate(today)})?`)) {
                        void setGameSetting(game.id, 'doubleResetDate', today)
                        void setGameSetting(game.id, 'doubleOverrides', {})
                      }
                    }}
                  >
                    The game just reset them
                  </button>
                  {' · '}
                  <button className="link" onClick={() => setFixingDoubles(true)}>
                    Fix one by one
                  </button>
                </>
              )}
            </small>
          </div>
        )}
      </div>

      <h3>Recent purchases</h3>
      <table className="data recent">
        <tbody>
          {recent.map((p) => {
            const a = purchaseAmounts(game, p)
            return (
              <tr key={p.id} className="clickable" onClick={() => onEdit(p)} title="Click to edit">
                <td>{formatDate(p.date)}</td>
                <td>
                  {p.lines.map((l, i) => (
                    <span key={i}>
                      {i > 0 && ', '}
                      {l.qty > 1 ? `${l.qty}× ${l.name}` : l.name}
                      {l.firstTimeDouble && <span className="tag">double</span>}
                    </span>
                  ))}
                </td>
                <td className="muted">{channelName(channelKey(p))}</td>
                <td className="n">{p.gift ? 'gift' : formatMoney(a.spent)}</td>
                <td className="n">
                  <button
                    className="link"
                    onClick={(e) => {
                      e.stopPropagation()
                      onEdit(p)
                    }}
                  >
                    Edit
                  </button>
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>

      <h3>By item</h3>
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
          const rows = s.byItem.filter((i) => i.category === cat).sort((a, b) => b.spent - a.spent)
          const total = s.byCategory.get(cat)
          if (!total) return null
          return (
            <tbody key={cat}>
              <tr className="group">
                <td>{CATEGORY_LABELS[cat]}</td>
                <td className="n">{total.count || ''}</td>
                <td className="n">{formatMoney(total.spent)}</td>
                <td className="n">{formatMoney(total.list)}</td>
                <td className="n">{formatMoney(total.discount)}</td>
                <td className="n">
                  <Pct b={total} />
                </td>
                <td className="n">{num(total.currency)}</td>
              </tr>
              {rows.map((r) => (
                <tr key={r.itemId}>
                  <td className="indent">
                    {r.name}
                    {r.firstTimeCount > 0 && <span className="tag">{r.firstTimeCount > 1 ? `${r.firstTimeCount}× double` : 'double'}</span>}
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
              ))}
              {cat === 'other' && rows.length === 0 && (
                <tr>
                  <td className="indent muted">Web-shop bonuses</td>
                  <td colSpan={5} />
                  <td className="n">{num(total.currency)}</td>
                </tr>
              )}
            </tbody>
          )
        })}
        <tfoot>
          <tr>
            <td>Total</td>
            <td />
            <td className="n">{formatMoney(s.totals.spent)}</td>
            <td className="n">{formatMoney(s.totals.list)}</td>
            <td className="n">{formatMoney(s.totals.discount)}</td>
            <td className="n">{formatPercent(s.totals.discountRate)}</td>
            <td className="n">{num(s.totals.currency)}</td>
          </tr>
        </tfoot>
      </table>
      {s.totals.giftCount > 0 && (
        <p className="hint">
          Includes {s.totals.giftCount} gift{s.totals.giftCount > 1 ? 's' : ''}: currency counted, no spend.
        </p>
      )}

      <div className="two-col">
        <section>
          <h3>By channel</h3>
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
              {[...s.byChannel.entries()]
                .sort((a, b) => b[1].spent - a[1].spent)
                .map(([id, b]) => (
                  <tr key={id}>
                    <td>{channelName(id)}</td>
                    <td className="n">{b.count}</td>
                    <td className="n">{formatMoney(b.spent)}</td>
                    <td className="n">{formatMoney(b.discount)}</td>
                    <td className="n">
                      <Pct b={b} />
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
        <section>
          <h3>By patch</h3>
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
              {[...s.byPatch.entries()]
                .sort((a, b) => comparePatch(VERSIONS[game.id], a[0], b[0]))
                .map(([patch, b]) => (
                  <tr key={patch}>
                    <td>{patch}</td>
                    <td className="n">{formatMoney(b.spent)}</td>
                    <td className="n">{formatMoney(b.discount)}</td>
                    <td className="n">{num(b.currency)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </section>
      </div>

      <h3>By month</h3>
      <table className="data months">
        <tbody>
          {[...s.byMonth.entries()]
            .sort((a, b) => b[0].localeCompare(a[0]))
            .map(([m, b]) => (
              <tr key={m}>
                <td>{formatMonth(m)}</td>
                <td className="bar-cell">
                  <div className="bar" style={{ width: `${(b.spent / maxMonth) * 100}%` }} />
                </td>
                <td className="n">{formatMoney(b.spent)}</td>
                <td className="n muted">saved {formatMoney(b.discount)}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </div>
  )
}
