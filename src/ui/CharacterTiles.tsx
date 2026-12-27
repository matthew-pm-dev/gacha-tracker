import type { ReactNode } from 'react'
import { filterCharacters, type CharacterFilter } from '../calc/loadouts'
import { gearArt } from '../games/gear/art'
import { elementStyle, type GearGame, type RosterCharacter } from './gearText'

export function Portrait({ game, character: c }: { game: GearGame; character: RosterCharacter }) {
  const src = gearArt(game.gameId, 'characters', c.name)
  return src ? <img className="portrait" src={src} alt="" loading="lazy" /> : <span className="portrait letter">{c.name[0]}</span>
}

/** `onPin`: with a star that makes them a favorite. */
export function CharacterTile({ game, character: c, note, pinned, onPin, onClick }: { game: GearGame; character: RosterCharacter; note: string; pinned?: boolean; onPin?: () => void; onClick: () => void }) {
  const tile = (
    <button type="button" className="character-tile" style={elementStyle(c)} onClick={onClick}>
      <span className="picture">
        <Portrait game={game} character={c} />
        {c.element && <img className="element" src={gearArt(game.gameId, 'icons', c.element)} alt={c.element} />}
      </span>
      <b>{c.name}</b>
      <small>{note}</small>
    </button>
  )
  if (!onPin) return tile
  return (
    <div className="pin-tile">
      {tile}
      <button type="button" className="pin" aria-pressed={pinned} aria-label={`Favorite: ${c.name}`} title={pinned ? 'Remove from favorites' : 'Add to favorites: comes first'} onClick={onPin}>
        {pinned ? '★' : '☆'}
      </button>
    </div>
  )
}

/** Search, and a button per element (and weapon) that says how many characters it leaves. */
export function CharacterFilters({ game, list, filter, onChange, placeholder, weapons, children }: {
  game: GearGame
  list: RosterCharacter[]
  filter: CharacterFilter
  onChange: (f: CharacterFilter) => void
  placeholder: string
  weapons?: boolean
  children?: ReactNode
}) {
  const buttons = (kind: 'element' | 'weapon', options: string[]) => (
    <div className="character-filter" role="group" aria-label={kind === 'element' ? 'Element' : 'Weapon'}>
      {options.map((o) => {
        const on = filter[kind] === o
        const count = filterCharacters(list, { ...filter, [kind]: o }).length
        return (
          <button key={o} type="button" title={o} aria-pressed={on} disabled={!count && !on} style={kind === 'element' ? elementStyle({ name: '', element: o }) : undefined} onClick={() => onChange({ ...filter, [kind]: on ? undefined : o })}>
            <img src={gearArt(game.gameId, 'icons', o)} alt={o} />
            {count}
          </button>
        )
      })}
    </div>
  )
  return (
    <div className="character-filters">
      <input type="search" value={filter.text} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange({ ...filter, text: e.target.value })} />
      {buttons('element', game.cfg.elements)}
      {weapons && buttons('weapon', game.cfg.weapons)}
      {children}
    </div>
  )
}
