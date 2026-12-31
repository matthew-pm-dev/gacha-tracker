import { useMemo, useState } from 'react'
import { chanceText, chanceWith, type Limit, type PlanOdds, planOdds, pullsForChance } from '../calc/odds'
import { shownName } from '../calc/names'
import { bannerType, pityGroup, rarityName } from '../calc/pulls'
import type { BannerChoice } from '../calc/session'
import type { Banner, Pull } from '../db/types'
import type { GameConfig, PullConfig } from '../games/types'

const num = (n: number) => n.toLocaleString('en-CA')
type Held = { have: number; most?: number }

/**
 * Pull savings tab, for games with a `plan` (Arknights): the pulls held, the pity that carries over, and
 * the chance of the featured unit on each kind of banner. What's paid for with another kind of pull is folded.
 */
export function PullOdds({ game, cfg, live, runs, pulls, pullsFor }: { game: GameConfig; cfg: PullConfig; live: BannerChoice[]; runs: Banner[]; pulls: Pull[]; pullsFor: Record<string, Held> }) {
  const [more, setMore] = useState(false)
  // By content: the list of running banners is a new one on every redraw.
  const running = JSON.stringify(live)
  const lines = useMemo(() => planOdds(cfg, JSON.parse(running) as BannerChoice[], runs, pulls), [cfg, running, runs, pulls])
  const groups = game.bank?.groups ?? []
  const top = rarityName(cfg, cfg.rarities[0])
  return (
    <div className="pity-standing">
      <h3>Pity and chances</h3>
      {runs.length === 0 && <p className="hint">Log your pulls on the Pull tracker tab, so this counts from your real pity.</p>}
      <section className={`pull-odds ${more ? 'more' : ''}`}>
        {groups.map((g, i) => {
          const mine = lines.filter((l) => (l.type.bankGroup ?? groups[0].id) === g.id)
          const held = pullsFor[g.id]
          if (!mine.length || !held) return null
          const table = <OddsTable cfg={cfg} lines={mine} held={held} top={top} />
          // The pity that carries over: that of the group's first kind that shares it.
          const carried = mine.find((l) => l.type.carries !== false)
          const name = carried && (bannerType(cfg, pityGroup(cfg, carried.type.id)) ?? carried.type).name.replace(' Headhunting', '')
          if (i > 0)
            return (
              <details key={g.id}>
                <summary>
                  {name ?? g.name}: <span className="unit">{carried ? `pity ${carried.pity},` : ''}</span>{' '}
                  <span className="unit">chances with your {num(held.have)} pulls</span>
                </summary>
                {table}
              </details>
            )
          return (
            <div key={g.id}>
              <div className="odds-top">
                <div>
                  <b>{num(held.have)}</b> <span className="muted">pulls</span>
                  {held.most != null && <span className="muted unit">, {num(held.most)} if you convert</span>}
                </div>
                {carried && (
                  <div>
                    <b>{carried.pity}</b> <span className="muted">of {carried.type.hardPity}</span> <span className="muted unit">{name} pity</span>
                  </div>
                )}
              </div>
              {table}
            </div>
          )
        })}
        <button className="link odds-more" aria-expanded={more} onClick={() => setMore(!more)}>
          {more ? 'Fewer details' : 'More details'}
        </button>
      </section>
    </div>
  )
}

function OddsTable({ cfg, lines, held, top }: { cfg: PullConfig; lines: PlanOdds[]; held: Held; top: string }) {
  return (
    <table className="data">
      <thead>
        <tr>
          <th>Chance of the featured {top}</th>
          <th className="n">With {num(held.have)}</th>
          {held.most != null && (
            <th className="n" title="With everything you can convert">
              With {num(held.most)}
            </th>
          )}
          <th className="n odds-wide" title="Pulls for an even chance">50% by</th>
          <th className="n odds-wide" title="Pulls for a 90% chance">90% by</th>
          <th className="odds-wide">Guarantee</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((l) => {
          const half = pullsForChance(l.odds, 0.5)
          const most = pullsForChance(l.odds, 0.9)
          return (
            <tr key={l.key}>
              <td>
                {l.row.name}
                {l.row.goal && <span className="muted unit">, {l.got > 0 && l.row.of && l.type.focus ? (l.got < l.row.of ? 'the other one' : 'another copy') : l.row.goal}</span>}
                {l.banners.length > 0 && <div className="muted small">{l.banners.map((b) => shownName(cfg, b.name)).join(', ')}</div>}
                {l.run && (
                  <div className="muted small">
                    <span className="unit">{num(l.done)} pulls in</span>
                    {l.type.carries === false && <span className="unit">, pity {l.pity}</span>}
                  </div>
                )}
                <div className="muted small odds-less">
                  <span className="unit">50% by {half ?? '–'},</span> <span className="unit">90% by {most ?? '–'}.</span> <LimitText limit={l.limit} top={top} />
                </div>
              </td>
              <Chance p={chanceWith(l.odds, held.have)} />
              {held.most != null && <Chance p={chanceWith(l.odds, held.most)} />}
              <td className="n odds-wide">{half ?? '–'}</td>
              <td className="n odds-wide">{most ?? '–'}</td>
              <td className="muted small odds-wide">
                <LimitText limit={l.limit} top={top} />
              </td>
            </tr>
          )
        })}
      </tbody>
    </table>
  )
}

function Chance({ p }: { p: number }) {
  return <td className={`n chance ${p >= 0.9 ? 'good' : p >= 0.5 ? 'warn' : 'bad'}`}>{chanceText(p)}</td>
}

/** The guarantee's fixed number, then how far the player is: a number that is already less what they pulled reads like another rule. */
function LimitText({ limit, top }: { limit: Limit | null; top: string }) {
  if (!limit) return <span className="unit">None left on this banner</span>
  if (!limit.pulls && limit.kind === 'next') return <span className="unit">The next {top}</span>
  const done = limit.of - limit.pulls
  return (
    <>
      <span className="unit">{limit.kind === 'next' ? `Next ${top} after ${limit.of} pulls` : limit.pity ? `Certain by ${limit.of} pity` : `Certain by pull ${limit.of}`}</span>
      {done > 0 && ' '}
      {done > 0 && <span className="unit">({limit.kind === 'by' && limit.pity ? `${done} now` : `${done} done`})</span>}
    </>
  )
}
