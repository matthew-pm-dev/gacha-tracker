import type { Loadout } from '../db/types'
import { gearArt } from '../games/gear/art'
import { Portrait } from './CharacterTiles'
import { elementStyle, type GearGame, type RosterCharacter } from './gearText'

// For characters who can change their element (Genshin's Traveler), with builds for each, and for those who stand for the player, with a look to choose.

/** Whose builds are listed. `current`: undefined until one is picked. */
export function ElementPicker({ game, character, builds, current, onPick }: { game: GearGame; character: RosterCharacter; builds: Loadout[]; current?: string; onPick: (element: string) => void }) {
  return (
    <div className="character-filter element-picker" role="group" aria-label="Element">
      {character.adaptive!.elements.map((e) => (
        <button key={e} type="button" title={e} aria-pressed={e === current} style={elementStyle({ name: '', element: e })} onClick={() => onPick(e)}>
          <img src={gearArt(game.gameId, 'icons', e)} alt="" />
          <span className="name">{e}</span>
          <small>{builds.filter((b) => b.element === e).length || ''}</small>
        </button>
      ))}
    </div>
  )
}

/** Asked once; after that, a link at the bottom of the page changes it. */
export function LookPicker({ game, character, onPick }: { game: GearGame; character: RosterCharacter; onPick: (look: string) => void }) {
  return (
    <div className="look-picker" role="group" aria-label={`Which ${character.name} do you play?`}>
      <b>Who do you play?</b>
      {game.cfg.looks[character.name].names.map((look) => (
        <button key={look} type="button" onClick={() => onPick(look)}>
          <Portrait game={game} character={{ name: look }} />
          {look}
        </button>
      ))}
    </div>
  )
}
