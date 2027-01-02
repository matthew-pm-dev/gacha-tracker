import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { withoutAdvanced } from '../calc/advanced'
import { characterFor, elementOf, filterCharacters, offered, sortRoster, type CharacterFilter } from '../calc/loadouts'
import { toggleTeamBuild } from '../calc/conflicts'
import { releasedSets } from '../calc/customsets'
import { deleteReleasedBeta } from '../db/beta'
import { db } from '../db/db'
import { mergeReleased } from '../db/customsets'
import { addToRoster, setElement, setPinned } from '../db/loadouts'
import { getGameSetting, getGlobalSetting, setGameSetting, updateGameSetting, useGameSettings } from '../db/settings'
import { betaOnTop, inColumns, newTeamName, setMemberElement, type Team } from '../calc/teams'
import type { GearCharacter, GearConfig, GearSet } from '../games/gear/types'
import type { GameId } from '../games/types'
import { newId } from '../lib/id'
import { ManageBeta, BetaSwitch } from './BetaMode'
import { CharacterBuilds } from './CharacterBuilds'
import { CharacterFilters, CharacterTile, SortPicker } from './CharacterTiles'
import { CustomSets } from './CustomSets'
import { canOpen, capital, type GearGame, type RosterCharacter } from './gearText'
import { Members, TeamLinks, Teams } from './Teams'
import { loadLook, PageLook } from './looks/looks'
import { MergeReleased } from './UnknownArtifacts'
import { useGearScreen } from './useGearScreen'

/** Sets the player doesn't want to merge now. They're asked about again after a reload, and "Custom sets" has a button. */
const later = new Set<string>()

/** The Loadouts tab: the characters the player added, and one character's builds. `path`: its address. */
export function LoadoutsView({ gameId, cfg, path, character }: { gameId: GameId; cfg: GearConfig; path: string; character?: string }) {
  const screen = useGearScreen(gameId, cfg)
  const navigate = useNavigate()
  /** Whose page is open can be part of a team, which stays in the address: reloading and going back keep it. */
  const [params] = useSearchParams()
  const [editing, setEditing] = useState<Team | null>(null)
  const [lists, setLists] = useState<{ sets: GearSet[]; characters: GearCharacter[] } | null>(null)
  useEffect(() => {
    let gone = false
    void Promise.all([cfg.sets(), cfg.characters(), loadLook(cfg.look)]).then(([sets, characters]) => !gone && setLists({ sets, characters }))
    return () => {
      gone = true
    }
  }, [cfg])
  const saved = useLiveQuery(async () => {
    const of = { gameId }
    const [builds, gear, roster, teams, view, customSets, betaMode, advanced] = await Promise.all([db.loadouts.where(of).toArray(), db.gear.where(of).toArray(), db.roster.where(of).toArray(), getGameSetting(gameId, 'teams'), getGameSetting(gameId, 'loadoutsView'), getGameSetting(gameId, 'customSets'), getGameSetting(gameId, 'betaMode'), getGlobalSetting('advanced')])
    return { builds, gear, roster, teams: inColumns(teams), view, customSets, betaMode, advanced }
  }, [gameId])
  const advanced = !!saved?.advanced
  const [editSets, setEditSets] = useState(false)
  const [editBeta, setEditBeta] = useState(false)
  const customSets = saved?.customSets
  const beta = advanced && !!saved?.betaMode
  const [, setLater] = useState(0)
  const game = useMemo<GearGame | null>(() => {
    if (!lists || !customSets) return null
    // Until the player merged one that's out, theirs counts. Without advanced features there are only the real ones.
    const sets = advanced ? [...lists.sets.filter((s) => !customSets.some((c) => c.name === s.name)), ...customSets] : lists.sets
    return { gameId, cfg, characters: lists.characters, sets, beta }
  }, [lists, gameId, cfg, customSets, advanced, beta])
  if (!game || !saved || !lists) return null
  const shown = advanced ? saved : withoutAdvanced(saved, new Set(lists.sets.map((s) => s.name)))
  const data = { ...shown, gear: new Map(shown.gear.map((g) => [g.id, g])) }

  // Under the name in the game's list, also when it was read with a wrong letter.
  const nameOf = (name: string) => characterFor(game.characters, name)?.name ?? name
  const builds = data.builds.map((b) => ({ ...b, character: nameOf(b.character), element: elementOf(b, cfg.adaptive[nameOf(b.character)]) })).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  /** `element`: which one of theirs to open, when it isn't the last one. */
  const open = (name?: string, { team, element }: { team?: string; element?: string } = {}) => {
    const to = name ? `${path}/${encodeURIComponent(name)}` : path
    // From one member to the next, "back" still goes to all characters.
    const query = new URLSearchParams({ ...(team && { team }), ...(element && { element }) }).toString()
    void navigate(query ? `${to}?${query}` : to, { replace: !!character && !!name })
  }
  const rows = new Map(data.roster.map((r) => [nameOf(r.character), r]))
  /** `element`: for who can change theirs, instead of the last one that was open. */
  const find = (name: string, element?: string): RosterCharacter => {
    const c = game.characters.find((x) => x.name === name) ?? { name }
    const adaptive = cfg.adaptive[name]
    const look = rows.get(name)?.look
    return { ...c, ...(look && { look }), ...(adaptive && { adaptive, element: element ?? rows.get(name)?.element }) }
  }

  const teams = (beta ? betaOnTop(data.teams) : data.teams).map((t) => ({ ...t, members: t.members.map(nameOf) }))
  const team = teams.find((t) => t.id === params.get('team') && canOpen(game, t) && character && t.members.includes(character))
  if (character) {
    const asked = params.get('element')
    const who = find(character, team?.elements?.[character] ?? (asked && cfg.adaptive[character]?.elements.includes(asked) ? asked : undefined))
    // In a team, it's only for that team.
    const pickElement = async (element: string) => {
      if (team) return updateGameSetting(gameId, 'teams', (all) => setMemberElement(all, team.id, character, element))
      await setElement(gameId, character, element)
      if (asked) open(character)
    }
    const hidden = saved.builds.filter((b) => nameOf(b.character) === character && !builds.some((l) => l.id === b.id))
    const theirs = team ? [] : teams.filter((t) => canOpen(game, t) && t.members.includes(character))
    return (
      <>
        <PageLook look={cfg.look} element={who.element} />
        <CharacterBuilds key={character} game={game} known={rows.get(character)} hidden={hidden} onElement={pickElement} character={who} find={(name) => find(name, team?.elements?.[name])} play={team && { team, onAttach: (build) => void updateGameSetting(gameId, 'teams', (all) => toggleTeamBuild(all, team.id, build)) }} builds={builds} gear={data.gear} screen={screen} team={team && <TeamBar game={game} team={team} current={character} find={find} onOpen={(name) => open(name, { team: team.id })} onQuiet={(quiet) => void updateGameSetting(gameId, 'teams', (all) => all.map((t) => (t.id === team.id ? { ...t, quiet } : t)))} />} teamLinks={theirs.length > 0 && <TeamLinks game={game} teams={theirs} current={character} find={find} onOpen={(id) => open(character, { team: id })} />} betaSwitch={advanced && <BetaSwitch words={cfg.words} gameId={gameId} on={beta} />} backTo={team ? 'All teams' : `All ${cfg.words.characters}`} onBack={() => void setGameSetting(gameId, 'loadoutsView', team ? 'teams' : 'characters').then(() => open())} />
      </>
    )
  }
  const names = [...new Set([...rows.keys(), ...builds.map((b) => b.character)])]
  const roster = names.map((name) => {
    const own = builds.filter((b) => b.character === name)
    return { ...find(name), count: own.length, pinned: !!rows.get(name)?.pinned, last: [rows.get(name)?.createdAt ?? '', ...own.map((b) => b.updatedAt)].sort().at(-1)! }
  })
  const pieces = [...data.gear.values()]
  const hasBeta = [pieces, data.builds, data.roster, data.customSets, data.teams].some((list) => list.some((x) => x.beta))
  const out = advanced && !editSets && !editBeta ? releasedSets(lists.sets, data.customSets, pieces.map((p) => p.set)).find((r) => !later.has(`${gameId} ${r.to.name}`)) : undefined
  // Kept from last time, so the page opens on whichever the player uses.
  const view = (id: typeof data.view, label: string, count: number) => (
    <button type="button" aria-pressed={data.view === id} className={data.view === id ? 'active' : ''} onClick={() => void setGameSetting(gameId, 'loadoutsView', id)}>
      {label} <span className="muted small">{count}</span>
    </button>
  )
  return (
    <section className={beta ? 'builds beta-mode' : 'builds'}>
      <PageLook look={cfg.look} />
      {(roster.length > 0 || teams.length > 0 || advanced) && (
        <div className="loadout-views">
          {(roster.length > 0 || teams.length > 0) && (
            <div className="seg" role="group" aria-label="Shown">
              {view('characters', capital(cfg.words.characters), roster.length)}
              {view('teams', 'Teams', teams.length)}
            </div>
          )}
          {data.view === 'teams' && (roster.length > 0 || teams.length > 0) && (
            <button type="button" className="primary" onClick={() => setEditing({ id: newId(), name: newTeamName(teams), members: [] })}>
              <span className="text-sign">+</span> New team
            </button>
          )}
          {advanced && (
            <div className="end beta-tools">
              {/* Left of the switch, so turning it on doesn't move the switch away. */}
              {(beta || hasBeta) && (
                <button type="button" onClick={() => setEditBeta(true)}>
                  Manage beta
                </button>
              )}
              <BetaSwitch words={cfg.words} gameId={gameId} on={beta} />
              <button type="button" onClick={() => setEditSets(true)}>
                Custom sets
              </button>
            </div>
          )}
        </div>
      )}
      {data.view === 'teams' && (roster.length > 0 || teams.length > 0) ? <Teams game={game} teams={teams} editing={editing} setEditing={setEditing} roster={roster} find={find} onOpen={(name, id) => open(name, { team: id })} /> : <Roster game={game} roster={roster} onOpen={(name, element) => open(name, { element })} />}
      {editSets && <CustomSets game={game} real={lists.sets} onClose={() => setEditSets(false)} />}
      {editBeta && <ManageBeta game={game} onClose={() => setEditBeta(false)} />}
      {out && (
        <MergeReleased
          key={out.to.name}
          game={game}
          released={out}
          count={pieces.filter((p) => out.from.includes(p.set)).length}
          beta={pieces.filter((p) => p.beta && out.from.includes(p.set)).length}
          onMerge={() => mergeReleased(gameId, out)}
          onDelete={() => deleteReleasedBeta(gameId, out)}
          onLater={() => {
            later.add(`${gameId} ${out.to.name}`)
            setLater(later.size)
          }}
        />
      )}
    </section>
  )
}

/** On a character's page that was opened from a team: the others, one click away. */
function TeamBar({ game, team, current, find, onOpen, onQuiet }: { game: GearGame; team: Team; current: string; find: (name: string, element?: string) => RosterCharacter; onOpen: (name: string) => void; onQuiet: (quiet: boolean) => void }) {
  return (
    <nav className="team-bar" aria-label={team.name} style={{ '--team-size': game.cfg.teamSize, '--team-empty': game.cfg.teamSize - team.members.length } as CSSProperties}>
      <div className="team-bar-head">
        <b>
          {team.name} {team.beta && <span className="beta-tag">Beta</span>}
        </b>
        <button type="button" role="switch" aria-checked={!team.quiet} className="switch" title={`Marks ${game.cfg.words.pieces} that others in this team use too`} onClick={() => onQuiet(!team.quiet)}>
          Show shared {game.cfg.words.pieces}
          <span className="track" aria-hidden="true" />
        </button>
      </div>
      <Members game={game} members={team.members.map((m) => find(m, team.elements?.[m]))} current={current} onOpen={(name) => name !== current && onOpen(name)} />
    </nav>
  )
}

function Roster({ game, roster, onOpen }: { game: GearGame; roster: (RosterCharacter & { count: number; pinned: boolean; last: string })[]; onOpen: (name: string, element?: string) => void }) {
  const [filter, setFilter] = useState<CharacterFilter>({ text: '' })
  const [adding, setAdding] = useState(false)
  const { rosterSort: sort } = useGameSettings(game.gameId)
  const shown = sortRoster(filterCharacters(roster, filter), sort, game.cfg)
  return (
    <>
      {roster.length > 0 && (
        <CharacterFilters game={game} list={roster} filter={filter} onChange={setFilter} placeholder={`Search your ${game.cfg.words.characters}`}>
          <SortPicker gameId={game.gameId} />
        </CharacterFilters>
      )}
      {!roster.length && <p>Save which {game.cfg.words.pieces} your {game.cfg.words.characters} wear, and find them again when you want to switch. Start by adding {game.cfg.words.aCharacter}.</p>}
      <div className="character-tiles">
        <button type="button" className="character-tile add" onClick={() => setAdding(true)}>
          <span aria-hidden="true">+</span>
          Add {game.cfg.words.character}
        </button>
        {shown.map((c) => (
          <CharacterTile key={c.name} game={game} character={c} note={c.count ? `${c.count} ${c.count === 1 ? 'build' : 'builds'}` : 'No builds yet'} pinned={c.pinned} onPin={() => void setPinned(game.gameId, c.name, !c.pinned)} onClick={() => onOpen(c.name, c.adaptive && filter.elements?.length ? c.element : undefined)} />
        ))}
      </div>
      {roster.length > 0 && !shown.length && <p className="hint">None of your {game.cfg.words.characters} match.</p>}
      {adding && (
        <AddCharacter
          game={game}
          list={game.characters.filter((c) => !roster.some((r) => r.name === c.name)).map((c) => ({ ...c, adaptive: game.cfg.adaptive[c.name] }))}
          onClose={() => setAdding(false)}
          onAdd={async (name) => {
            await addToRoster(game.gameId, name, game.beta)
            onOpen(name)
          }}
        />
      )}
    </>
  )
}

function AddCharacter({ game, list, onAdd, onClose }: { game: GearGame; list: (RosterCharacter & GearCharacter)[]; onAdd: (name: string) => Promise<void>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [filter, setFilter] = useState<CharacterFilter>({ text: '' })
  const { showUpcoming } = useGameSettings(game.gameId)
  const choices = offered(list, showUpcoming)
  useEffect(() => {
    dialog.current?.showModal()
    // On a phone, the keyboard would cover the list.
    if (matchMedia('(pointer: fine)').matches) dialog.current?.querySelector('input')?.focus()
  }, [])
  const shown = sortRoster(filterCharacters(choices, filter), 'new', game.cfg)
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
          <h2>Add {game.cfg.words.character}</h2>
          <button type="button" className="icon" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <CharacterFilters game={game} list={choices} filter={filter} onChange={setFilter} placeholder={`Search all ${game.cfg.words.characters}`} weapons>
          {list.some((c) => c.upcoming) && (
            <button type="button" role="switch" aria-checked={showUpcoming} className="switch" title="Announced for the next version" onClick={() => void setGameSetting(game.gameId, 'showUpcoming', !showUpcoming)}>
              Show upcoming {game.cfg.words.characters}
              <span className="track" aria-hidden="true" />
            </button>
          )}
        </CharacterFilters>
        <div className="character-tiles">
          {shown.map((c) => (
            <CharacterTile key={c.name} game={game} character={c} note={c.stars ? game.cfg.rarityLabel(c.stars) : 'Rarity not known yet'} onClick={() => void onAdd(c.name)} />
          ))}
          {!shown.length && <p className="hint">Nobody matches. {capital(game.cfg.words.characters)} you already added aren't listed.</p>}
        </div>
      </form>
    </dialog>
  )
}
