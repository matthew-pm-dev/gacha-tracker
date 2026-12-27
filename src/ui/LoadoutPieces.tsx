import type { ReactNode } from 'react'
import type { PieceFacts } from '../calc/loadouts'
import type { GearConfig } from '../games/gear/types'

const valueText = (value: number, percent: boolean) => (percent ? `${value.toFixed(1)}%` : value.toLocaleString('en'))

/** Like "CRIT DMG 62.2%". */
function mainText(cfg: GearConfig, p: PieceFacts): string {
  const main = cfg.mains.find((m) => m.id === p.main)
  return main ? `${main.label} ${valueText(main.max[p.stars], main.percent)}` : p.main
}

/** Like "ATK+19 · CRIT Rate+7.4%", in the game's order. */
function substatText(cfg: GearConfig, p: PieceFacts): string {
  return p.substats
    .map((s) => {
      const stat = cfg.substats.find((x) => x.id === s.id)
      return stat ? `${stat.label}+${valueText(s.value, stat.percent)}` : s.id
    })
    .join(' · ')
}

/** The slots of a build with the piece in each. `now`: the one to go to. `marks`: what's done already. `extra`: shown under the piece. */
export function PieceList({ cfg, order, pieces, now, marks = {}, extra = {} }: { cfg: GearConfig; order: string[]; pieces: Record<string, PieceFacts | undefined>; now?: string | null; marks?: Record<string, string | undefined>; extra?: Record<string, ReactNode> }) {
  return (
    <ul className="gear-slots">
      {order.map((slot) => {
        const p = pieces[slot]
        return (
          <li key={slot} className={slot === now ? 'now' : marks[slot] ? 'done' : undefined} aria-current={slot === now ? 'step' : undefined}>
            <span className="mark">{marks[slot] ? '✓' : ''}</span>
            <div>
              <span className="unit">{cfg.slots.find((s) => s.id === slot)?.label}</span>
              {p && (
                <>
                  : <b className="unit">{p.set}</b>
                </>
              )}
              {marks[slot] && <span className="unit">&nbsp;({marks[slot]})</span>}
              {p && (
                <small>
                  {mainText(cfg, p)} · {substatText(cfg, p)}
                </small>
              )}
              {extra[slot]}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
