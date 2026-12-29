import { useState } from 'react'
import { bannerStats, bannerType, rarityName, type PullRow } from '../calc/pulls'
import type { Banner } from '../db/types'
import type { PullConfig } from '../games/types'

const one = (n: number | null) => (n == null ? '–' : n.toFixed(1))
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : '–')

/** First stats per banner type, from the logged pulls (what the old sheets tracked). */
export function PullStats({ cfg, runs, rows }: { cfg: PullConfig; runs: Banner[]; rows: PullRow[] }) {
  const [open, setOpen] = useState(false)
  const every = bannerStats(cfg, runs, rows)
  if (!every.length) return null
  // With many banner types: the ones players care about most (or the first few, if none of those), and an arrow for the rest.
  const first = cfg.statsFirst && every.filter((s) => cfg.statsFirst!.includes(s.type))
  const main = first && (first.length ? cfg.statsFirst!.flatMap((id) => first.filter((s) => s.type === id)) : every.slice(0, 2))
  const rest = main ? every.filter((s) => !main.includes(s)) : []
  const stats = main ? [...main, ...(open ? rest : [])] : every
  const top = rarityName(cfg, cfg.rarities[0])
  const anyLimited = cfg.bannerTypes.some((t) => t.lossToLimited)
  const anySpark = cfg.bannerTypes.some((t) => t.spark != null || t.shop)
  // Games without rate-up odds (HI3: pity counts to the featured item) skip the win/loss columns.
  const odds = cfg.bannerTypes.some((t) => t.rateUp != null)
  const table = (
    <>
      <div className="wide">
        <table className="data">
          <thead>
            <tr>
              <th />
              <th className="n">Pulls</th>
              <th className="n">{top}</th>
              {odds && (
                <th className="n" title="Featured units pulled (rate-up won, guaranteed or spark)">
                  Featured
                </th>
              )}
              <th className="n" title={`Average pity of a ${top}`}>
                Avg pity
              </th>
              <th className="n" title="Pulls spent per featured unit">
                Pulls / featured
              </th>
              {odds && (
                <>
                  <th className="n" title="Rate-ups won by chance">
                    Won
                  </th>
                  <th className="n" title="Rate-ups lost">
                    Lost
                  </th>
                  <th className="n" title="Share of the rate-ups left to chance that were lost">
                    Loss rate
                  </th>
                  <th className="n" title="Featured for certain, by the banner's rules">
                    Guaranteed
                  </th>
                </>
              )}
              {anySpark && (
                <th className="n" title="Featured from the spark count, or bought in the spark shop">
                  Spark
                </th>
              )}
              {anyLimited && (
                <th className="n" title="Losses that went to a past limited unit / to the standard pool">
                  Lost to limited / standard
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {stats.map((s) => {
              const t = bannerType(cfg, s.type)
              const rateUp = t?.rateUp != null
              return (
                <tr key={s.type}>
                  <td>
                    <span className="nowrap">{t?.name ?? s.type}</span>{' '}
                    <span className="muted small nowrap">
                      ({s.runs} banner{s.runs === 1 ? '' : 's'})
                    </span>
                  </td>
                  <td className="n">{s.pulls.toLocaleString('en-CA')}</td>
                  <td className="n">{s.top}</td>
                  {odds && <td className="n">{rateUp ? s.featured : '–'}</td>}
                  <td className="n">{one(s.avgPity)}</td>
                  <td className="n">{rateUp ? one(s.pullsPerFeatured) : t?.featuredPity && s.top ? one(s.pulls / s.top) : '–'}</td>
                  {odds && (
                    <>
                      <td className="n">{rateUp ? s.wins : '–'}</td>
                      <td className="n">{rateUp ? s.losses : '–'}</td>
                      <td className="n">{rateUp ? pct(s.losses, s.rateUpTries) : '–'}</td>
                      <td className="n">{rateUp && (t?.guarantee || t?.focus || t?.claim || t?.rateUp === 1) ? s.guaranteed : '–'}</td>
                    </>
                  )}
                  {anySpark && <td className="n">{t?.spark != null || t?.shop ? s.sparks : '–'}</td>}
                  {anyLimited && <td className="n">{t?.lossToLimited ? `${s.lostLimited} / ${s.losses - s.lostLimited}` : '–'}</td>}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      {rest.length > 0 && (
        <button className="link subtle" aria-expanded={open} onClick={() => setOpen(!open)}>
          {open ? '▾ Fewer banner types' : `▸ ${rest.length} more banner type${rest.length === 1 ? '' : 's'}`}
        </button>
      )}
      {(!main || open) && <p className="hint">Counts only what's logged here; pity counts from pull numbers, so unlogged low-rarity pulls don't matter.</p>}
    </>
  )
  if (main)
    return (
      <section className="pull-stats">
        <h3>Stats</h3>
        {table}
      </section>
    )
  return (
    <details className="pull-stats" open>
      <summary>Stats</summary>
      {table}
    </details>
  )
}
