import { useState } from 'react'
import { nameKey } from '../calc/pulls'
import { shownName } from '../calc/names'
import { db } from '../db/db'
import type { BannerType, GameConfig, PullConfig } from '../games/types'
import { todayISO } from '../lib/dates'
import { newId } from '../lib/id'
import { pullClass } from './pullStyle'

/** Logs a top-rarity unit that didn't come from a banner (Arknights' recruitment), as an entry of its own. */
export function OutsideUnit({ game, cfg, type, onClose, onAdded }: { game: GameConfig; cfg: PullConfig; type: BannerType; onClose: () => void; onAdded: () => void }) {
  const [search, setSearch] = useState('')
  const [date, setDate] = useState(todayISO())
  const units = (type.outside?.units ?? []).filter((n) => nameKey(shownName(cfg, n)).includes(nameKey(search.trim())))
  const rarity = cfg.rarities[0]

  async function add(name: string) {
    const now = new Date().toISOString()
    const id = newId()
    await db.transaction('rw', db.banners, db.pulls, async () => {
      await db.banners.add({ id, gameId: game.id, type: type.id, name, startDate: date, featured: [], featuredMinor: [], startPity: 0, startGuaranteed: false, pulls: 0, createdAt: now, updatedAt: now })
      await db.pulls.add({ id: newId(), gameId: game.id, bannerId: id, n: 0, free: true, name, rarity, kind: type.kind, date, createdAt: now })
    })
    onAdded()
    onClose()
  }

  return (
    <div className="session">
      <div className="form-head">
        <h2>{type.name}: who did you get?</h2>
        <button onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <div className="row">
        <input placeholder="Search…" value={search} onChange={(e) => setSearch(e.target.value)} />
        <input type="date" value={date} max={todayISO()} onChange={(e) => setDate(e.target.value)} title="The day you got it" />
      </div>
      <div className="pick-list">
        {units.map((n) => (
          <button key={n} className={`pick ${pullClass(cfg, rarity, type.kind, undefined)}`} disabled={!date} onClick={() => void add(n)}>
            {shownName(cfg, n)}
          </button>
        ))}
      </div>
      {!units.length && <p className="hint">Nobody by that name can be recruited, as far as the list knows.</p>}
    </div>
  )
}
