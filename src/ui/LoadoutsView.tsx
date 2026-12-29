import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { characterFor, filterCharacters, sortRoster, type CharacterFilter, type RosterSort } from '../calc/loadouts'
import { db } from '../db/db'
import { addToRoster, setPinned } from '../db/loadouts'
import { setGameSetting, useGameSettings } from '../db/settings'
import type { GearCharacter, GearConfig, GearSet } from '../games/gear/types'
import type { GameId } from '../games/types'
import { CharacterBuilds } from './CharacterBuilds'
import { CharacterFilters, CharacterTile } from './CharacterTiles'
import type { GearGame, RosterCharacter } from './gearText'
import { useGearScreen } from './useGearScreen'

/** The Loadouts tab: the characters the player added, and one character's builds. `path`: its address. */
export function LoadoutsView({ gameId, cfg, path, character }: { gameId: GameId; cfg: GearConfig; path: string; character?: string }) {
  const screen = useGearScreen(gameId, cfg)
  const navigate = useNavigate()
  const [lists, setLists] = useState<{ sets: GearSet[]; characters: GearCharacter[] } | null>(null)
  useEffect(() => {
    let gone = false
    void Promise.all([cfg.sets(), cfg.characters()]).then(([sets, characters]) => !gone && setLists({ sets, characters }))
    return () => {
      gone = true
    }
  }, [cfg])
  const data = useLiveQuery(async () => {
    const of = { gameId }
    const [builds, gear, roster] = await Promise.all([db.loadouts.where(of).toArray(), db.gear.where(of).toArray(), db.roster.where(of).toArray()])
    return { builds, gear: new Map(gear.map((g) => [g.id, g])), roster }
  }, [gameId])
  const game = useMemo<GearGame | null>(() => lists && { gameId, cfg, ...lists }, [lists, gameId, cfg])
  if (!game || !data) return null

  // Under the name in the game's list, also when it was read with a wrong letter.
  const nameOf = (name: string) => characterFor(game.characters, name)?.name ?? name
  const builds = data.builds.map((b) => ({ ...b, character: nameOf(b.character) })).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  const open = (name?: string) => void navigate(name ? `${path}/${encodeURIComponent(name)}` : path)
  const find = (name: string): RosterCharacter => game.characters.find((c) => c.name === name) ?? { name }

  const rows = new Map(data.roster.map((r) => [nameOf(r.character), r]))
  if (character) return <CharacterBuilds key={character} game={{ ...game, recommended: rows.get(character)?.recommended }} character={find(character)} builds={builds} gear={data.gear} screen={screen} onBack={() => open()} />
  const names = [...new Set([...rows.keys(), ...builds.map((b) => b.character)])]
  const roster = names.map((name) => {
    const own = builds.filter((b) => b.character === name)
    return { ...find(name), count: own.length, pinned: !!rows.get(name)?.pinned, last: [rows.get(name)?.createdAt ?? '', ...own.map((b) => b.updatedAt)].sort().at(-1)! }
  })
  return <Roster game={game} roster={roster} onOpen={open} />
}

const SORTS: Record<RosterSort, string> = { new: 'Newest or buffed', name: 'Name', element: 'Element', recent: 'Last changed' }

function Roster({ game, roster, onOpen }: { game: GearGame; roster: (RosterCharacter & { count: number; pinned: boolean; last: string })[]; onOpen: (name: string) => void }) {
  const [filter, setFilter] = useState<CharacterFilter>({ text: '' })
  const [adding, setAdding] = useState(false)
  const { rosterSort: sort } = useGameSettings(game.gameId)
  const shown = sortRoster(filterCharacters(roster, filter), sort, game.cfg)
  return (
    <section className="builds">
      {roster.length > 0 && (
        <CharacterFilters game={game} list={roster} filter={filter} onChange={setFilter} placeholder="Search your characters">
          <label className="sort">
            Sort
            <select value={sort} onChange={(e) => void setGameSetting(game.gameId, 'rosterSort', e.target.value as RosterSort)}>
              {Object.entries(SORTS).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
        </CharacterFilters>
      )}
      {!roster.length && <p>Save which artifacts your characters wear, and find them again when you want to switch. Start by adding a character.</p>}
      <div className="character-tiles">
        <button type="button" className="character-tile add" onClick={() => setAdding(true)}>
          <span aria-hidden="true">+</span>
          Add character
        </button>
        {shown.map((c) => (
          <CharacterTile key={c.name} game={game} character={c} note={c.count ? `${c.count} ${c.count === 1 ? 'build' : 'builds'}` : 'No builds yet'} pinned={c.pinned} onPin={() => void setPinned(game.gameId, c.name, !c.pinned)} onClick={() => onOpen(c.name)} />
        ))}
      </div>
      {roster.length > 0 && !shown.length && <p className="hint">None of your characters match.</p>}
      {adding && (
        <AddCharacter
          game={game}
          list={game.characters.filter((c) => !roster.some((r) => r.name === c.name))}
          onClose={() => setAdding(false)}
          onAdd={async (name) => {
            await addToRoster(game.gameId, name)
            onOpen(name)
          }}
        />
      )}
    </section>
  )
}

function AddCharacter({ game, list, onAdd, onClose }: { game: GearGame; list: GearCharacter[]; onAdd: (name: string) => Promise<void>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [filter, setFilter] = useState<CharacterFilter>({ text: '' })
  useEffect(() => {
    dialog.current?.showModal()
    // On a phone, the keyboard would cover the list.
    if (matchMedia('(pointer: fine)').matches) dialog.current?.querySelector('input')?.focus()
  }, [])
  const shown = sortRoster(filterCharacters(list, filter), 'new', game.cfg)
  return (
    <dialog ref={dialog} className="add-character" onClose={onClose}>
      <form
        className="purchase-form"
        onSubmit={(e) => {
          // Enter adds the only one left.
          e.preventDefault()
          if (shown.length === 1) void onAdd(shown[0].name)
        }}
      >
        <div className="form-head">
          <h2>Add character</h2>
          <button type="button" className="icon" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <CharacterFilters game={game} list={list} filter={filter} onChange={setFilter} placeholder="Search all characters" weapons />
        <div className="character-tiles">
          {shown.map((c) => (
            <CharacterTile key={c.name} game={game} character={c} note={'★'.repeat(c.stars)} onClick={() => void onAdd(c.name)} />
          ))}
          {!shown.length && <p className="hint">Nobody matches. Characters you already added aren't listed.</p>}
        </div>
      </form>
    </dialog>
  )
}
