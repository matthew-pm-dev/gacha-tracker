import { useMemo, useState } from 'react'
import type { ResolvedItem } from '../calc/items'
import { channelKey, channelLabel } from '../calc/channels'
import { patchOn } from '../calc/patches'
import { ALL_SECTIONS, buildShare } from '../calc/share'
import { VERSIONS } from '../games/versions'
import { grantsValue, purchaseAmounts, taxedPrice } from '../calc/purchase'
import { daysLeftText, doubleStatus, lastOfCategory, passLevel, subscriptionStatus, summarize } from '../calc/summary'
import { perDayStart, setGameSetting, useGameSettings, useGlobalSetting } from '../db/settings'
import type { Purchase } from '../db/types'
import type { GameConfig } from '../games/types'
import { formatDate } from '../lib/dates'
import { formatMoney } from '../lib/money'
import { useToday } from './hooks'
import { ShareDialog } from './ShareDialog'
import { ReportKpis, ReportTables } from './SummaryReport'

interface Props {
  game: GameConfig
  items: ResolvedItem[]
  purchases: Purchase[]
  onAdd: () => void
  onEdit: (p: Purchase) => void
  /** The Share window is open (the button is in the page header). */
  sharing: boolean
  onShareClose: () => void
}

const num = (n: number) => Math.round(n).toLocaleString('en-CA')

export function SummaryView({ game, items, purchases, onAdd, onEdit, sharing, onShareClose }: Props) {
  const customChannels = useGlobalSetting('customChannels')
  const settings = useGameSettings(game.id)
  const today = useToday()
  const [fixingDoubles, setFixingDoubles] = useState(false)
  const s = useMemo(
    () => summarize(game, purchases, { startDate: perDayStart(settings), today }),
    [game, purchases, settings, today],
  )
  const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!
  const channelName = (key: string) => channelLabel(game, customChannels, key)
  const report = buildShare(game, s, { taken: today, sections: ALL_SECTIONS, channelName, versions: VERSIONS[game.id] })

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
  const recent = [...purchases]
    .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
    .slice(0, 5)

  return (
    <div className="summary">
      <ReportKpis game={game} data={report} />
      <StartDateChoice game={game} purchases={purchases} />

      <div className="reminders">
        {subItem && sub.expiresOn && (
          <div className={`reminder pass ${passLevel(sub.daysLeft)}`}>
            <b>{subItem.name}</b> ·{' '}
            {sub.daysLeft > 0 ? (
              <>
                <span className="left">{daysLeftText(sub.daysLeft)}</span> (runs out {formatDate(sub.expiresOn)})
              </>
            ) : (
              <span className="left">ran out {formatDate(sub.expiresOn)}</span>
            )}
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
            {livePatch && bp.patch === livePatch && (
              <span className="muted" title="The patch the app thinks is current, from its version list (it can lag behind the game)">
                {' '}
                · current patch: v{livePatch}
              </span>
            )}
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
      <div className="wide">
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
                  <td className="n">
                    {p.gift
                      ? 'gift'
                      : p.paidWith
                        ? `${p.paidAmount.toLocaleString('en-CA')} ${game.currencies.find((c) => c.id === p.paidWith)?.name ?? p.paidWith}s`
                        : formatMoney(a.spent)}
                  </td>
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
      </div>

      <ReportTables game={game} data={report} />
      {sharing && <ShareDialog game={game} summary={s} onClose={onShareClose} />}
    </div>
  )
}

/** Where per-day averages count from: when the user started playing, or their first purchase. */
function StartDateChoice({ game, purchases }: { game: GameConfig; purchases: Purchase[] }) {
  const settings = useGameSettings(game.id)
  const today = useToday()
  const [editing, setEditing] = useState(false)
  const first = purchases.reduce<string | null>((d, p) => (!d || p.date < d ? p.date : d), null)
  const set = (key: 'startDate' | 'useStartDate', v: string | null | boolean) => void setGameSetting(game.id, key, v as never)
  const dateInput = (
    <input
      type="date"
      aria-label="Started playing"
      defaultValue={settings.startDate ?? ''}
      max={today}
      autoFocus
      onBlur={(e) => {
        if (e.target.value) {
          set('startDate', e.target.value)
          set('useStartDate', true)
        }
        setEditing(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.currentTarget.blur()
        if (e.key === 'Escape') setEditing(false)
      }}
    />
  )
  if (!settings.startDate) {
    return (
      <p className="start-choice muted small">
        Per day counts from your first purchase{first && ` (${formatDate(first)})`}.{' '}
        {editing ? (
          <>Started playing on {dateInput}</>
        ) : (
          <button type="button" className="link" onClick={() => setEditing(true)}>
            Set when you started playing
          </button>
        )}
      </p>
    )
  }
  return (
    <p className="start-choice muted small">
      Per day counts from{' '}
      <span className="toggle" role="group" aria-label="Per day counts from">
        <button type="button" className={settings.useStartDate ? 'on' : ''} onClick={() => set('useStartDate', true)}>
          when you started playing ({formatDate(settings.startDate)})
        </button>
        <button type="button" className={settings.useStartDate ? '' : 'on'} onClick={() => set('useStartDate', false)}>
          your first purchase{first && ` (${formatDate(first)})`}
        </button>
      </span>{' '}
      {editing ? (
        dateInput
      ) : (
        <button type="button" className="link" onClick={() => setEditing(true)}>
          Change start date
        </button>
      )}
    </p>
  )
}
