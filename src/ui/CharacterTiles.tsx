import type { CSSProperties, ReactNode } from 'react'
import { filterCharacters, shownName, type CharacterFilter, type RosterSort } from '../calc/loadouts'
import { setGameSetting, useGameSettings } from '../db/settings'
import { gearArt } from '../games/gear/art'
import type { GameId } from '../games/types'
import { capital, elementStyle, type GearGame, type RosterCharacter } from './gearText'

/** Whose small portrait to show: the chosen look's, if it changes with that. */
const portraitOf = ({ cfg }: GearGame, c: RosterCharacter) => (c.look && cfg.looks[c.name]?.portraits ? c.look : c.name)

export function Portrait({ game, character: c }: { game: GearGame; character: RosterCharacter }) {
  const src = gearArt(game.gameId, 'characters', portraitOf(game, c))
  return src ? <img className="portrait" src={src} alt="" loading="lazy" /> : <span className="portrait letter">{c.name[0]}</span>
}

/** Small circles that mark whose an artifact is, like the game's own: the head from the side, sticking out at the top. */
export function Wearers({ game, who }: { game: GearGame; who: RosterCharacter[] }) {
  return (
    <span className="wearers">
      {who.map((c) => {
        const side = gearArt(game.gameId, 'sides', portraitOf(game, c))
        const src = side ?? gearArt(game.gameId, 'characters', portraitOf(game, c))
        return (
          <span key={c.name} className={side ? 'wearer' : 'wearer front'}>
            {src ? <img src={src} alt="" /> : c.name[0]}
          </span>
        )
      })}
    </span>
  )
}

/** The character's profile art, standing in the box at the top of their page with the face level with the name. Hats and hair stick
    out above the box, unless the picture is cut off there. For some only a part does (`sticksOut`). */
export function ProfileArt({ game, name }: { game: GearGame; name: string }) {
  const { faces, cutOff, tops, sticksOut } = game.cfg
  const [x, y] = faces.others[name] ?? faces.usual
  const px = (n: number | undefined) => (n === undefined ? undefined : `${n}px`)
  const part = sticksOut?.[name]
  // The files are twice the size they're shown at.
  const style = { '--top': px((tops?.[name] ?? 0) / 2), '--from': px(part?.from), '--until': px(part?.until), '--high': px(part?.high) }
  return (
    <span className={cutOff.includes(name) ? 'profile-art cut' : 'profile-art'} style={style as CSSProperties}>
      <img src={gearArt(game.gameId, 'profiles', name)} alt="" style={{ '--x': x, '--y': y } as CSSProperties} />
    </span>
  )
}

/** As the game's star does on a click, in both directions: it shrinks from the size it has and comes back in its new color. */
function pop(star: Element) {
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) star.animate([{ scale: 0.35, offset: 0.5 }], { duration: 250, easing: 'ease-in-out' })
}

/** `onPin`: with a star that makes them a favorite. `picked`: for choosing several, whether this is one of them. */
export function CharacterTile({ game, character: c, note, picked, disabled, pinned, onPin, onClick }: { game: GearGame; character: RosterCharacter; note: string; picked?: boolean; disabled?: boolean; pinned?: boolean; onPin?: () => void; onClick: () => void }) {
  const tile = (
    <button type="button" className="character-tile" data-stars={c.stars} style={elementStyle(c)} aria-pressed={picked} disabled={disabled} onClick={onClick}>
      <span className="picture">
        <Portrait game={game} character={c} />
        <span className="tile-kinds">
          {c.element && <img src={gearArt(game.gameId, 'icons', c.special ?? c.element)} alt={c.special ?? c.element} />}
          {game.cfg.roles && c.weapon && <img src={gearArt(game.gameId, 'icons', c.weapon)} alt={c.weapon} />}
        </span>
        {c.upcoming && <span className="upcoming-tag">Upcoming</span>}
      </span>
      <b>{shownName(c)}</b>
      <small>{note}</small>
    </button>
  )
  if (!onPin) return tile
  return (
    <div className="pin-tile">
      {tile}
      <button type="button" className="pin" aria-pressed={pinned} aria-label={`Favorite: ${c.name}`} title={pinned ? 'Remove from favorites' : 'Add to favorites: comes first'} onClick={(e) => (pop(e.currentTarget.firstElementChild!), onPin())}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M11.56 4.32Q12.00 3.30 12.44 4.32L14.60 9.33L20.02 9.83Q21.13 9.93 20.29 10.67L16.20 14.26L17.40 19.58Q17.64 20.67 16.68 20.10L12.00 17.32L7.32 20.10Q6.36 20.67 6.60 19.58L7.80 14.26L3.71 10.67Q2.87 9.93 3.98 9.83L9.40 9.33Z" />
        </svg>
      </button>
    </div>
  )
}

/** Search, and a button per element (and weapon or role) that says how many characters it has. Several can be on, as in the game: any of those elements, with any of those weapons. */
export function CharacterFilters({ game, list, filter, onChange, placeholder, weapons, children }: {
  game: GearGame
  list: RosterCharacter[]
  filter: CharacterFilter
  onChange: (f: CharacterFilter) => void
  placeholder: string
  weapons?: boolean
  children?: ReactNode
}) {
  const buttons = (kind: 'elements' | 'weapons', options: string[]) => (
    <div className="character-filter" role="group" aria-label={capital(game.cfg.words[kind === 'elements' ? 'element' : 'weapon'])}>
      {options.map((o) => {
        const picked = filter[kind] ?? []
        const on = picked.includes(o)
        const count = filterCharacters(list, { ...filter, [kind]: [o] }).length
        return (
          <button key={o} type="button" title={o} aria-pressed={on} disabled={!count && !on} style={kind === 'elements' ? elementStyle({ name: '', element: o }) : undefined} onClick={() => onChange({ ...filter, [kind]: on ? picked.filter((p) => p !== o) : [...picked, o] })}>
            <img src={gearArt(game.gameId, 'icons', o)} alt={o} />
            {count}
          </button>
        )
      })}
    </div>
  )
  const search = <input type="search" value={filter.text} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange({ ...filter, text: e.target.value })} />
  // Roles are right below the elements, in the same columns. The box around it is there to measure the width.
  if (game.cfg.roles)
    return (
      <div className="role-filters">
        <div className="character-filters">
          {search}
          <div className="role-filter-bars" style={{ '--columns': Math.max(game.cfg.elements.length, game.cfg.weapons.length) } as CSSProperties}>
            {buttons('elements', game.cfg.elements)}
            {buttons('weapons', game.cfg.weapons)}
          </div>
          <div className="role-filter-more">{children}</div>
        </div>
      </div>
    )
  return (
    <div className="character-filters">
      {search}
      {buttons('elements', game.cfg.elements)}
      {weapons && buttons('weapons', game.cfg.weapons)}
      {children}
    </div>
  )
}

const SORTS: Record<RosterSort, string> = { new: 'Newest & buffed', name: 'Name', element: 'Element', recent: 'Last changed' }

/** The order of the characters. One setting for the Characters view and the team editor. */
export function SortPicker({ gameId }: { gameId: GameId }) {
  const { rosterSort: sort } = useGameSettings(gameId)
  return (
    <label className="sort">
      Sort
      <select value={sort} onChange={(e) => void setGameSetting(gameId, 'rosterSort', e.target.value as RosterSort)}>
        {Object.entries(SORTS).map(([id, label]) => (
          <option key={id} value={id}>
            {label}
          </option>
        ))}
      </select>
    </label>
  )
}
