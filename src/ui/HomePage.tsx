import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { currentRate, overallPerDay } from '../calc/overall'
import { type BankAmounts, groupPulls } from '../calc/bank'
import { patchOn } from '../calc/patches'
import { purchaseAmounts } from '../calc/purchase'
import { lastOfCategory, subscriptionStatus, summarize } from '../calc/summary'
import { db } from '../db/db'
import { setGlobalSetting, useGlobalSetting } from '../db/settings'
import { GAMES } from '../games'
import { VERSIONS } from '../games/versions'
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
  // The game settings the cards use: start date (and whether per day uses it) and the pull bank.
  const gameSettings = useLiveQuery(async () => {
    const out: Record<string, Record<string, unknown>> = {}
    for (const r of await db.settings.where('key').startsWith('game.').toArray()) {
      const [, id, key] = r.key.split('.')
      ;(out[id] ??= {})[key] = r.value
    }
    return out
  }, [])
  if (!purchases || !gameSettings) return null

  const today = todayISO()
  const stats = GAMES.filter((g) => g.available).map((game) => {
    const ps = purchases.filter((p) => p.gameId === game.id)
    const gs = gameSettings[game.id] ?? {}
    const startDate = (gs.startDate as string | null | undefined) ?? null
    const useStart = (gs.useStartDate as boolean | undefined) ?? true
    const t = summarize(game, ps, { startDate: useStart ? startDate : null, today }).totals
    // For the all-games figures: the earliest of the start date (if any) and first purchase.
    const first = ps.reduce<string | null>((d, p) => (!d || p.date < d ? p.date : d), null)
    const earliest = [startDate, first].filter((d): d is string => !!d).sort()[0] ?? null
    const last = ps.filter((p) => !p.paidWith).reduce<string | null>((d, p) => (!d || p.date > d ? p.date : d), null)
    const hasPass = game.catalog.some((c) => c.durationDays)
    const pass = hasPass && ps.length ? subscriptionStatus(ps, game.catalog, today) : null
    // Battle pass: the last one bought and the patch the app thinks is current.
    const bp = game.catalog.some((c) => c.category === 'battlepass') && ps.length ? lastOfCategory(ps, 'battlepass') : null
    const livePatch = patchOn(VERSIONS[game.id], today)
    // Pulls on hand, from what was typed in on the Pulls page.
    const bank = gs.bank as { amounts: BankAmounts; updatedAt: string | null } | undefined
    const groups = game.bank && bank?.updatedAt ? game.bank.groups.map((g) => groupPulls(g, bank.amounts)) : null
    // Convertible currency (HI3 Crystals, Origeometry) can go to any one group: shown once, as "up to".
    const pulls = groups && {
      at: bank!.updatedAt!,
      groups,
      extra: Math.max(0, ...groups.map((g) => g.extraPulls)),
      extraLabel: game.bank!.extraLabel ?? 'from converting',
    }
    const dated = ps.map((p) => ({ date: p.date, spent: purchaseAmounts(game, p).spent }))
    // Money purchases only: B-Chip spends aren't purchases of their own.
    return { game, count: t.count, t, last, pass, bp, livePatch, pulls, dated, earliest }
  })
  const total = stats.reduce((a, s) => ({ spent: a.spent + s.t.spent, discount: a.discount + s.t.discount }), {
    spent: 0,
    discount: 0,
  })
  const overall = overallPerDay(
    stats.map((s) => ({ spent: s.t.spent, start: s.earliest })),
    customStart,
    today,
  )
  const rate = currentRate(
    stats.map((s) => ({ start: s.earliest, purchases: s.dated })),
    rateDays,
    today,
  )

  return (
    <section>
      <h1>Overview</h1>
      {overall.start && (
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
        {stats.map(({ game, count, t, last, pass, bp, livePatch, pulls }) => {
          const primary = game.currencies.find((c) => c.id === game.primaryCurrency)!
          const hasPlayer = (pass && pass.expiresOn) || bp || pulls
          return (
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
                  </dl>
                </>
              ) : (
                <span className="muted">No purchases yet</span>
              )}
              {hasPlayer && (
                <dl className="card-stats player">
                  {pass && pass.expiresOn && (
                    <>
                      <dt>Monthly pass</dt>
                      <dd className={pass.daysLeft <= 5 ? 'warn' : ''}>
                        {pass.daysLeft > 0 ? `${pass.daysLeft} days left` : 'ran out'}
                      </dd>
                    </>
                  )}
                  {bp && (
                    <>
                      <dt>Battle pass</dt>
                      {livePatch && bp.patch === livePatch ? (
                        <dd>
                          <span className="value ok">✓ bought for v{bp.patch}</span>
                          <small title="The patch the app thinks is current, from its version list (it can lag behind the game)">
                            current patch: v{livePatch}
                          </small>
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
                      <dd>
                        <span className="value">
                          {pulls.groups
                            .map((g) => `${num(g.rawPulls)}${pulls.groups.length > 1 ? ` ${g.group.name.split(' (')[0].replace(/ pulls$/i, '').toLowerCase()}` : ''}`)
                            .join(' · ')}
                        </span>
                        {pulls.extra > 0 && (
                          <small>
                            + up to {num(pulls.extra)} {pulls.extraLabel}
                          </small>
                        )}
                        <small>as of {formatDate(pulls.at)}</small>
                      </dd>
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
        })}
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
            ({overall.custom ? 'when you first played a gacha' : 'the earliest start date or first purchase in any game'})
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
