import type { Loadout } from '../db/types'
import { gearArt } from '../games/gear/art'
import { Portrait } from './CharacterTiles'
import { elementStyle, type GearGame, type RosterCharacter } from './gearText'

// For characters who can change their element (Genshin's Traveler): they have builds for each, and a look to choose.

/** Whose builds are listed. `current`: undefined for the ones saved before the app asked, as long as there are any. */
export function ElementPicker({ game, character, builds, current, onPick }: { game: GearGame; character: RosterCharacter; builds: Loadout[]; current?: string; onPick: (element?: string) => void }) {
  const loose = builds.filter((b) => !b.element).length
  return (
    <div className="character-filter element-picker" role="group" aria-label="Element">
      {character.adaptive!.elements.map((e) => (
        <button key={e} type="button" title={e} aria-pressed={e === current} style={elementStyle({ name: '', element: e })} onClick={() => onPick(e)}>
          <img src={gearArt(game.gameId, 'icons', e)} alt="" />
          <span className="name">{e}</span>
          <small>{builds.filter((b) => b.element === e).length || ''}</small>
        </button>
      ))}
      {loose > 0 && (
        <button type="button" aria-pressed={!current} onClick={() => onPick()}>
          No element yet <small>{loose}</small>
        </button>
      )}
    </div>
  )
}

/** Asked once; after that, a link at the bottom of the page changes it. */
export function LookPicker({ game, character, onPick }: { game: GearGame; character: RosterCharacter; onPick: (look: string) => void }) {
  return (
    <div className="look-picker" role="group" aria-label={`Which ${character.name} do you play?`}>
      <b>Who do you play?</b>
      {character.adaptive!.looks.map((look) => (
        <button key={look} type="button" onClick={() => onPick(look)}>
          <Portrait game={game} character={{ name: look }} />
          {look}
        </button>
      ))}
    </div>
  )
}
