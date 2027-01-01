import { useLiveQuery } from 'dexie-react-hooks'
import { enoughPulls, type HeldPulls, type PlannedFilter } from '../calc/bank'
import { ownersText, shownName } from '../calc/names'
import { rarityName } from '../calc/pulls'
import { bannersNow, findRun } from '../calc/session'
import { standing } from '../calc/standing'
import { db } from '../db/db'
import type { Banner } from '../db/types'
import type { GameConfig, PullConfig } from '../games/types'
import { todayISO } from '../lib/dates'
import { useNow } from './hooks'
import { PullOdds } from './PullOdds'
import { usePullData } from './pullSessionState'

const num = (n: number) => n.toLocaleString('en-CA')

/**
 * Pull savings tab: where each banner type's pity stands (from the pull history) and the most a
 * featured unit can take: a fixed number, with the pity built and the pulls held added up against it.
 * `pullsFor`: pulls held per bank group (see pullsToCompare).
 */
export function PityStanding({
  game,
  cfg,
  pullsFor,
}: {
  game: GameConfig
  cfg: PullConfig
  pullsFor: (counts?: PlannedFilter) => Record<string, HeldPulls>
}) {
  const runs = useLiveQuery(() => db.banners.where('gameId').equals(game.id).toArray(), [game.id])
  const pulls = useLiveQuery(() => db.pulls.where('gameId').equals(game.id).toArray(), [game.id])
  const data = usePullData(game.id)
  const clock = useNow()
  if (!runs || !pulls || data === undefined) return null
  if (cfg.plan) return <PullOdds game={game} cfg={cfg} live={data ? bannersNow(cfg, data, todayISO(), clock) : []} runs={runs} pulls={pulls} pullsFor={pullsFor()} />
  if (runs.length === 0) {
    return <p className="hint">Log your pulls on the Pull tracker tab to see your pity here.</p>
  }

  const today = todayISO()
  const live = data ? bannersNow(cfg, data, today, clock) : []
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
          if (type.retired || (type.rateUp == null && !hasRuns)) return null
          const s = standing(cfg, type, runs, pulls, current)
          // One not everyone pulls on: only while it matters to this player (BannerType.sideline).
          if (type.sideline === 'pulled' && !hasRuns) return null
          if (type.sideline === 'running' && !running.length && !s.pity && !s.owed) return null
          const group = type.bankGroup ?? firstGroup
          const { worst } = s
          // Pulls for the next banner are no help on one that's already being pulled on, and some never work on this kind.
          const onThis = worst?.by === 'banner' && !worst.next && worst.built > 0
          const held = pullsFor((p) => !onThis && (!p.only || p.only === type.id))[group]
          const left = held ? pullsFor()[group].have - held.have : 0
          const verdict = worst && held ? enoughPulls(held, worst.pulls, worst.built) : null
          const unit = type.featuredPity ? 'featured one' : `featured ${top}`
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
                <b>{s.pity}</b> <span className="muted">of {type.hardPity} pity</span>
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
              {worst && (
                <div className="pity-worst small">
                  {worst.next && (
                    <div className="muted">{running.length > 1 && current ? `You got the ${unit} on ${shownName(cfg, current.name)}, so this is for another banner.` : `You got this banner's ${unit}, so this is for the next banner.`}</div>
                  )}
                  <div>
                    <span className="unit">
                      Worst case: <b>{num(worst.pulls)} pulls</b>
                    </span>{' '}
                    <span className="unit muted">for the {unit}</span>
                  </div>
                  <div className="muted">
                    <span className="unit">
                      {num(worst.built)} {worst.by === 'pity' ? 'pity' : worst.next || !current ? 'done' : running.length > 1 ? `done on ${shownName(cfg, current.name)}` : 'done on this banner'}
                    </span>
                    {verdict && (
                      <>
                        {' '}
                        <span className="unit">+ {num(held.have)} saved</span> <span className="unit">= {num(verdict.total)}</span>
                        {verdict.most != null && ' '}
                        {verdict.most != null && <span className="unit">({num(verdict.most)} if you convert)</span>}
                      </>
                    )}
                  </div>
                  {verdict && <b className={verdict.level}>{verdict.text}</b>}
                  {left > 0 && <div className="muted">Without the {num(left)} pulls for the next banner.</div>}
                  {type.worstNote && <div className="muted">{type.worstNote}</div>}
                </div>
              )}
            </section>
          )
        })}
      </div>
    </div>
  )
}
