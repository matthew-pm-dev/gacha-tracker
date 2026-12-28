import { useState } from 'react'
import { shownName } from '../calc/names'
import { bannerType, rarityName } from '../calc/pulls'
import type { BannerChoice } from '../calc/session'
import type { PullConfig } from '../games/types'
import { withArt } from './artBackground'
import { rarityColor } from './pullStyle'

/** Before the first pull on a banner where the player chooses the rate-ups (Arknights' Orienteering and Kernel Locating). */
export function ChooseRateUps({ cfg, choice, art, onCancel, onDone }: { cfg: PullConfig; choice: BannerChoice; art?: string; onCancel: () => void; onDone: (c: BannerChoice) => void }) {
  const [featured, setFeatured] = useState<string[]>([])
  const [minor, setMinor] = useState<string[]>([])
  const [top, mid] = bannerType(cfg, choice.type)?.choose ?? [0, 0]
  const group = (rarity: number, names: string[], count: number, picked: string[], set: (names: string[]) => void) => (
    <div className="picks">
      <div className="muted small">
        {rarityName(cfg, rarity)}: {picked.length} of {count}
      </div>
      <div className="pick-list">
        {names.map((n) => {
          const on = picked.includes(n)
          return (
            <button
              key={n}
              className={`pick rarity-${rarityColor(cfg, rarity)}${on ? ' chosen' : ''}`}
              aria-pressed={on}
              disabled={!on && picked.length >= count}
              onClick={() => set(on ? picked.filter((x) => x !== n) : [...picked, n])}
            >
              {shownName(cfg, n)}
            </button>
          )
        })}
      </div>
    </div>
  )
  return (
    <div {...withArt('session live', art, bannerType(cfg, choice.type)?.weaponArt)}>
      <div className="form-head">
        <h2>{choice.name}: which ones did you choose?</h2>
        <button onClick={onCancel} aria-label="Close">
          ✕
        </button>
      </div>
      <p className="hint">The game locks these in for the whole banner, so pick the same ones here.</p>
      {group(cfg.rarities[0], choice.featured, top, featured, setFeatured)}
      {group(cfg.rarities[1], choice.featuredMinor, mid, minor, setMinor)}
      <div className="actions">
        <button className="primary" disabled={featured.length !== top || minor.length !== mid} onClick={() => onDone({ ...choice, featured, featuredMinor: minor })}>
          Start pulling
        </button>
        <button onClick={onCancel}>Cancel</button>
      </div>
    </div>
  )
}
