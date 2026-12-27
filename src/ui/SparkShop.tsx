import { shownName } from '../calc/names'
import type { ItemInfo } from '../calc/session'
import { db } from '../db/db'
import type { Pull } from '../db/types'
import type { PullConfig } from '../games/types'
import { pullClass } from './pullStyle'

/** The banner's spark shop, in the live logger: a click logs what was bought. */
export function SparkShop({ cfg, choices, left, bought, onBuy, onClose }: {
  cfg: PullConfig
  choices: { item: ItemInfo; cost: number }[]
  /** Below 0: more was bought than the pull count allows. */
  left: number
  bought: Pull[]
  onBuy: (item: ItemInfo, cost: number) => void
  onClose: () => void
}) {
  return (
    <div className="picks">
      <div className="form-head">
        <span className="small">
          What did you buy? <b className={left < 0 ? 'warn' : ''}>{left}</b> spark left
          {left < 0 && <span className="warn">: is the pull count right?</span>}
        </span>
        <button onClick={onClose} aria-label="Close the spark shop">
          ✕
        </button>
      </div>
      <div className="pick-list">
        {choices.map(({ item, cost }) => (
          <button key={item.name} className={`pick ${pullClass(cfg, item.rarity, item.kind, undefined)}`} onClick={() => onBuy(item, cost)}>
            {shownName(cfg, item.name)} <span className="muted small">{cost}</span>
          </button>
        ))}
      </div>
      {bought.length > 0 && (
        <div className="small">
          Bought:{' '}
          {bought.map((p) => (
            <button key={p.id} className="chip-btn" title="Remove this purchase" onClick={() => void db.pulls.delete(p.id)}>
              {shownName(cfg, p.name)} · {p.spark} ✕
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
