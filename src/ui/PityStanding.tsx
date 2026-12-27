import { useLiveQuery } from 'dexie-react-hooks'
import { enoughPulls } from '../calc/bank'
import { ownersText, shownName } from '../calc/names'
import { rarityName } from '../calc/pulls'
import { bannersNow, findRun } from '../calc/session'
import { standing } from '../calc/standing'
import { db } from '../db/db'
import type { Banner } from '../db/types'
import type { GameConfig, PullConfig } from '../games/types'
import { todayISO } from '../lib/dates'
import { usePullData } from './pullSessionState'

/**
 * Pull savings tab: where each banner type's pity stands (from the pull history) and whether the pulls
 * held are enough for a certain featured unit. `pullsFor`: pulls per bank group (see pullsToCompare).
 */
export function PityStanding({
  game,
  cfg,
  pullsFor,
}: {
  game: GameConfig
  cfg: PullConfig
  pullsFor: Record<string, { have: number; most?: number }>
}) {
  const runs = useLiveQuery(() => db.banners.where('gameId').equals(game.id).toArray(), [game.id])
  const pulls = useLiveQuery(() => db.pulls.where('gameId').equals(game.id).toArray(), [game.id])
  const data = usePullData(game.id)
  if (!runs || !pulls || data === undefined) return null
  if (runs.length === 0) {
    return <p className="hint">Log your pulls on the Pull tracker tab to see your pity here.</p>
  }

  const today = todayISO()
  const live = data ? bannersNow(cfg, data, today) : []
  const top = rarityName(cfg, cfg.rarities[0])
  const firstGroup = game.bank?.groups[0]?.id ?? ''

  return (
    <div className="pity-standing">
      <h3>Pity</h3>
      <div className="pity-cards">
        {cfg.bannerTypes.map((type) => {
          // The run on a banner of this type running now (Genshin can have two at once: the latest pulled on).
          const current =
            live
              .filter((b) => b.type === type.id && b.featured.length > 0)
              .map((b) => findRun(cfg, runs, b))
              .filter((r): r is Banner => !!r)
              .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] ?? null
          const hasRuns = runs.some((r) => r.type === type.id)
          const running = live.filter((b) => b.type === type.id && b.featured.length > 0)
          const runningNow = running.length > 0
          // With this many kinds, only the ones running now (Arknights).
          if (cfg.tabs && !runningNow) return null
          if (type.retired || (type.rateUp == null && !hasRuns)) return null
          const s = standing(cfg, type, runs, pulls, current)
          const group = type.bankGroup ?? firstGroup
          const verdict = s.toFeatured != null && pullsFor[group] ? enoughPulls(pullsFor[group], s.toFeatured) : null
          return (
            <section key={type.id} className="pity-card">
              <div className="muted small">{type.name}</div>
              {running.map((b) => {
                const owners = ownersText(cfg, data, b.featured)
                return (
                  <div key={`${b.startDate}|${b.name}`} className="small">
                    {shownName(cfg, b.name)}
                    {owners && <div className="owners">{owners}</div>}
                  </div>
                )
              })}
              <div className="pity-now">
                <b>{s.pity}</b> <span className="muted">pity</span>
              </div>
              <div className="small">
                {type.featuredPity ? 'Featured' : top} by {type.hardPity}: <b>{s.toHardPity}</b> to go
              </div>
              {type.rateUp != null && (
                <div className="small">
                  Next {top}:{' '}
                  {s.guaranteed ? (
                    <b className="good">the featured one</b>
                  ) : (
                    `a ${Math.round(type.rateUp * 100)}/${100 - Math.round(type.rateUp * 100)}`
                  )}
                </div>
              )}
              {s.toSpark != null && (
                <div className="small muted">
                  Featured by pull {type.spark} on {current || runningNow ? 'this' : 'the next'} banner: {s.toSpark} to go
                </div>
              )}
              {s.toFocus ? (
                <div className="small muted">
                  Next {top} is a featured one after <b>{s.toFocus}</b> more pulls
                </div>
              ) : null}
              {s.toClaim != null && (
                <div className="small muted">
                  Extra limited {top} at {type.claim} pulls: {s.toClaim} to go
                </div>
              )}
              {verdict && (
                <div className={`pity-verdict small ${verdict.level}`}>
                  {type.featuredPity ? 'The featured one is' : `Featured ${top}`} certain within <b>{s.toFeatured}</b> pulls.{' '}
                  {verdict.text}
                </div>
              )}
              {(type.spark != null || type.focus != null || type.claim != null) && s.toFeatured == null && <div className="small muted">Already got the featured unit on this banner.</div>}
            </section>
          )
        })}
      </div>
    </div>
  )
}
