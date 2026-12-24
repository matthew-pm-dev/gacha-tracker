import { useMemo, useState } from 'react'
import { channelKey, channelLabel } from '../calc/channels'
import { purchaseAmounts } from '../calc/purchase'
import { useGlobalSetting } from '../db/settings'
import type { Purchase } from '../db/types'
import { CATEGORY_LABELS, CATEGORY_ORDER, type GameConfig, type ItemCategory } from '../games/types'
import { formatDate } from '../lib/dates'
import { HOME_CURRENCY, formatMoney, formatPercent } from '../lib/money'

interface Props {
  game: GameConfig
  purchases: Purchase[]
  onEdit: (p: Purchase) => void
}

export function HistoryView({ game, purchases, onEdit }: Props) {
  const [category, setCategory] = useState<ItemCategory | ''>('')
  const [channel, setChannel] = useState('')
  const [search, setSearch] = useState('')
  const customChannels = useGlobalSetting('customChannels')
  const label = (p: Purchase) => channelLabel(game, customChannels, channelKey(p))

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return purchases
      .filter((p) => !category || p.lines.some((l) => l.category === category))
      .filter((p) => !channel || channelKey(p) === channel)
      .filter(
        (p) =>
          !q ||
          p.lines.some((l) => l.name.toLowerCase().includes(q)) ||
          p.note.toLowerCase().includes(q) ||
          label(p).toLowerCase().includes(q) ||
          p.patch.includes(q),
      )
      .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      .map((p) => ({ p, a: purchaseAmounts(game, p) }))
  }, [purchases, category, channel, search, game, customChannels]) // eslint-disable-line react-hooks/exhaustive-deps

  const totals = rows.reduce(
    (t, { a }) => ({ spent: t.spent + a.spent, list: t.list + a.list, discount: t.discount + a.discount }),
    { spent: 0, list: 0, discount: 0 },
  )
  // Channels that actually appear in this game's purchases, for the filter.
  const usedChannels = [...new Set(purchases.map(channelKey))].map((k) => ({ key: k, name: channelLabel(game, customChannels, k) }))

  if (purchases.length === 0) return <p className="muted">No purchases yet.</p>

  return (
    <div>
      <div className="filters">
        <input placeholder="Search items, notes, patch…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={category} onChange={(e) => setCategory(e.target.value as ItemCategory | '')}>
          <option value="">All categories</option>
          {CATEGORY_ORDER.map((c) => (
            <option key={c} value={c}>
              {CATEGORY_LABELS[c]}
            </option>
          ))}
        </select>
        <select value={channel} onChange={(e) => setChannel(e.target.value)}>
          <option value="">All channels</option>
          {usedChannels.map((c) => (
            <option key={c.key} value={c.key}>
              {c.name}
            </option>
          ))}
        </select>
        <span className="muted">
          {rows.length} shown · click a purchase to edit or delete it · {formatMoney(totals.spent)} spent · {formatMoney(totals.discount)} saved
        </span>
      </div>
      <div className="wide">
        <table className="data history">
          <thead>
            <tr>
              <th>Date</th>
              <th>Items</th>
              <th>Channel</th>
              <th>Patch</th>
              <th className="n">Paid</th>
              <th className="n">Cost ({HOME_CURRENCY})</th>
              <th className="n">List</th>
              <th className="n">Saved</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ p, a }) => (
              <tr key={p.id} onClick={() => onEdit(p)} className="clickable" title="Click to edit">
                <td>{formatDate(p.date)}</td>
                <td>
                  {p.lines.map((l, i) => (
                    <div key={i}>
                      {l.qty > 1 && `${l.qty}× `}
                      {l.name}
                      {l.firstTimeDouble && <span className="tag">2×</span>}
                    </div>
                  ))}
                  {p.gift && <span className="tag">gift</span>}
                  {p.note && <div className="muted small">{p.note}</div>}
                </td>
                <td>{label(p)}</td>
                <td>{p.patch}</td>
                <td className="n">
                  {p.gift
                    ? '—'
                    : p.paidWith
                      ? `${p.paidAmount.toLocaleString('en-CA')} ${game.currencies.find((c) => c.id === p.paidWith)?.name ?? p.paidWith}s`
                      : formatMoney(p.paidAmount, p.paidCurrency)}
                </td>
                <td className="n">
                  {p.gift || p.paidWith ? '—' : formatMoney(a.spent)}
                  {a.source === 'estimate' && (
                    <span className="mark" title="Estimated from the exchange rate. Add the bank charge to make it exact.">
                      {' '}
                      ≈
                    </span>
                  )}
                  {a.source === 'bank' && (
                    <span className="mark good" title="Matches the bank statement">
                      {' '}
                      ✓
                    </span>
                  )}
                </td>
                <td className="n">{p.gift || p.paidWith ? '—' : formatMoney(a.list)}</td>
                <td className="n">
                  {p.gift || p.paidWith ? '—' : (
                    <>
                      {formatMoney(a.discount)}
                      {a.list > 0 && <span className="muted"> {formatPercent(a.discount / a.list)}</span>}
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
