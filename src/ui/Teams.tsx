import { useEffect, useRef, useState } from 'react'
import { filterCharacters, offered, shownName, sortRoster, type CharacterFilter } from '../calc/loadouts'
import { arrangeOnTop, arrangeTeams, columnsOf, inColumns, restoreTeam, toggleMember, type Team } from '../calc/teams'
import { saveTeam, tagTeam } from '../db/beta'
import { setGameSetting, updateGameSetting, useGameSettings } from '../db/settings'
import { CharacterFilters, CharacterTile, Portrait, SortPicker } from './CharacterTiles'
import { SortableCards } from './SortableCards'
import { canOpen, elementStyle, type GearGame, type RosterCharacter } from './gearText'
import { setNotice } from './notices'
import { refuse } from './refuse'
import { UndoBar } from './UndoBar'

type Listed = RosterCharacter & { count: number; pinned: boolean; last: string }

/** The player's teams. A click on anyone opens their builds, with the rest of the team one click away. `editing`: the team in the editor, which can be a new one. */
export function Teams({ game, teams, editing, setEditing, roster, find, onOpen }: { game: GearGame; teams: Team[]; editing: Team | null; setEditing: (team: Team | null) => void; roster: Listed[]; find: (name: string, element?: string) => RosterCharacter; onOpen: (name: string, team: string) => void }) {
  const [deleted, setDeleted] = useState<{ team: Team; at: number } | null>(null)
  const [deleting, setDeleting] = useState<Team | null>(null)
  const change = (to: (teams: Team[]) => Team[]) => updateGameSetting(game.gameId, 'teams', (all) => to(inColumns(all)))
  return (
    <>
      {!teams.length && <p>Group the {game.cfg.words.characters} you play together. Opening one of them then keeps the others one click away, to equip the whole team in a row.</p>}
      <SortableCards
        className="teams"
        byButtons
        columns={columnsOf(teams).map((c) => c.map((t) => t.id))}
        onReorder={(_, columns) => void change((all) => (game.beta ? arrangeOnTop : arrangeTeams)(all, columns))}
        group={game.beta ? { ids: teams.filter((t) => t.beta).map((t) => t.id), first: true } : undefined}
        cards={teams.map((t) => ({
          id: t.id,
          name: t.name,
          card: (
            // Anywhere but on a button opens the first member. With the keyboard, that's their own button.
            <article className={teamClass(game, t)} onClick={(e) => {
                if ((e.target as Element).closest('button:not([aria-disabled])')) return
                // With the dots, which are beside the box.
                if (!canOpen(game, t)) refuse(e.currentTarget.closest<HTMLElement>('.card-slot')!, 'Turn on beta mode to open beta teams.')
                else if (t.members[0]) onOpen(t.members[0], t.id)
              }}>
              <div className="team-head">
                <div className="team-name">
                  <b>{t.name}</b> {t.beta && <span className="beta-tag" title={game.beta ? undefined : 'Turn on beta mode to change it'}>Beta</span>}
                </div>
                <div className="team-buttons">
                  {(game.beta || t.beta) && (
                    <button type="button" className="link" aria-label={t.beta ? `Make ${t.name} live` : `Tag ${t.name} as beta`} onClick={() => void tagTeam(game.gameId, t, !t.beta)}>
                      {t.beta ? 'Make live' : 'Tag as beta'}
                    </button>
                  )}
                  {/* While beta mode is off, a beta team can only be moved, made live or deleted. */}
                  {(game.beta || !t.beta) && (
                    <button type="button" className="link" aria-label={`Edit ${t.name}`} onClick={() => setEditing(t)}>
                      Edit
                    </button>
                  )}
                  <button type="button" className="link danger" aria-label={`Delete ${t.name}`} onClick={() => setDeleting(t)}>
                    Delete
                  </button>
                </div>
              </div>
              <Members game={game} members={t.members.map((m) => find(m, t.elements?.[m]))} onOpen={canOpen(game, t) ? (name) => onOpen(name, t.id) : undefined} />
            </article>
          ),
        }))}
      />
      {editing && (
        <EditTeam
          game={game}
          team={editing}
          isNew={!teams.some((t) => t.id === editing.id)}
          roster={roster}
          find={find}
          onClose={() => setEditing(null)}
          onSave={async (team) => {
            const copied = await saveTeam(game.gameId, team, team.members.filter((name) => !roster.some((r) => r.name === name)), !!game.beta)
            if (copied) setNotice('Saved as a beta copy. The live team is unchanged.')
            setEditing(null)
          }}
          onDelete={() => setDeleting(editing)}
        />
      )}
      {deleting && (
        <DeleteTeam
          team={deleting}
          onClose={() => setDeleting(null)}
          onDelete={async () => {
            let at = 0
            await change((all) => {
              at = all.findIndex((t) => t.id === deleting.id)
              return all.filter((t) => t.id !== deleting.id)
            })
            setDeleted({ team: deleting, at })
            setDeleting(null)
            setEditing(null)
          }}
        />
      )}
      {deleted && (
        <UndoBar change={deleted} ms={10_000} onClose={() => setDeleted(null)}>
          <span>
            Deleted: <b>{deleted.team.name}</b>
          </span>
          <button
            type="button"
            className="link"
            onClick={async () => {
              await change((all) => restoreTeam(all, deleted.team, deleted.at))
              setDeleted(null)
            }}
          >
            Undo
          </button>
        </UndoBar>
      )}
    </>
  )
}

/** Like builds: beta ones have a tint, and are gray while beta mode is off. */
const teamClass = (game: GearGame, t: Team) => `team${t.beta ? ' beta' : ''}${canOpen(game, t) ? '' : ' off'}`

/** More teams than this are behind a button, so they stay on one line or two. */
const LINKS = 4

/** On a page that wasn't opened from a team: the teams they're in, recognizable by the others in it. */
export function TeamLinks({ game, teams, current, find, onOpen }: { game: GearGame; teams: Team[]; current: string; find: (name: string, element?: string) => RosterCharacter; onOpen: (team: string) => void }) {
  const [all, setAll] = useState(false)
  const shown = all || teams.length <= LINKS ? teams : teams.slice(0, LINKS - 1)
  return (
    <nav className="team-links" aria-label="Teams">
      <span className="muted small">Teams</span>
      {shown.map((t) => (
        <button key={t.id} type="button" className={t.beta ? 'beta' : undefined} title={`${t.name}${t.beta ? ' (beta)' : ''}: ${t.members.map((m) => shownName(find(m), game.cfg)).join(', ')}`} onClick={() => onOpen(t.id)}>
          <span className="name">{t.name}</span>
          {t.members.filter((m) => m !== current).map((m) => {
            const c = find(m, t.elements?.[m])
            return (
              <span key={m} className="mate" style={elementStyle(c)}>
                <Portrait game={game} character={c} />
              </span>
            )
          })}
        </button>
      ))}
      {shown.length < teams.length && (
        <button type="button" className="link" onClick={() => setAll(true)}>
          +{teams.length - shown.length} more
        </button>
      )}
    </nav>
  )
}

/** The team's members side by side. `current`: whose page is open. Without `onOpen`, they can't be opened. */
export function Members({ game, members, current, onOpen }: { game: GearGame; members: RosterCharacter[]; current?: string; onOpen?: (name: string) => void }) {
  return (
    <div className="members" style={{ gridTemplateColumns: `repeat(${game.cfg.teamSize}, minmax(0, 1fr))` }}>
      {members.map((c) => (
        <button key={c.name} type="button" style={elementStyle(c)} aria-current={c.name === current ? 'true' : undefined} aria-disabled={!onOpen || undefined} onClick={() => onOpen?.(c.name)}>
          <Portrait game={game} character={c} />
          <span>{shownName(c, game.cfg)}</span>
        </button>
      ))}
    </div>
  )
}

/** Asks before deleting a team, from its box or the editor. */
function DeleteTeam({ team, onDelete, onClose }: { team: Team; onDelete: () => Promise<void>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  // Opening the dialog focuses its first button, which would be the one that deletes.
  const cancel = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    dialog.current?.showModal()
    cancel.current?.focus()
  }, [])
  return (
    <dialog ref={dialog} className="name-build" onClose={onClose}>
      <div className="purchase-form">
        <h2>Delete {team.name}?</h2>
        <p>Only the team goes: {team.members.join(', ')} and their builds stay.</p>
        <div className="recruit-actions">
          <button type="button" className="danger" onClick={() => void onDelete()}>
            Delete
          </button>
          <button ref={cancel} type="button" onClick={() => dialog.current?.close()}>
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  )
}

function EditTeam({ game, team, isNew, roster, find, onSave, onDelete, onClose }: {
  game: GearGame
  team: Team
  isNew: boolean
  roster: Listed[]
  find: (name: string, element?: string) => RosterCharacter
  onSave: (team: Team) => Promise<void>
  onDelete: () => void
  onClose: () => void
}) {
  const size = game.cfg.teamSize
  const { rosterSort: sort, addedOnly, showUpcoming } = useGameSettings(game.gameId)
  const dialog = useRef<HTMLDialogElement>(null)
  const [name, setName] = useState(team.name)
  const [members, setMembers] = useState(team.members)
  const [elements, setElements] = useState(team.elements ?? {})
  const [filter, setFilter] = useState<CharacterFilter>({ text: '' })
  useEffect(() => {
    dialog.current?.showModal()
    // On a phone, the keyboard would cover the list.
    if (matchMedia('(pointer: fine)').matches) dialog.current?.querySelector<HTMLInputElement>('input[type=search]')?.focus()
  }, [])
  // Anyone can be picked: who isn't one of the player's own yet is added to them.
  // Without any of their own, the switch isn't there: it would leave nobody.
  const onlyOwn = addedOnly && roster.length > 0
  const others = onlyOwn ? [] : offered(game.characters, showUpcoming).filter((c) => !roster.some((r) => r.name === c.name)).map((c) => find(c.name))
  const list: (RosterCharacter & Partial<Listed>)[] = [...roster, ...others]
  const shown = sortRoster(filterCharacters(list, filter), sort, game.cfg)
  const pick = (c: RosterCharacter) => {
    setMembers(toggleMember(members, c.name, size))
    // Who can change theirs gets the one they're shown with. Another one is picked on their page, from the team.
    if (c.adaptive && c.element && !members.includes(c.name)) setElements({ ...elements, [c.name]: c.element })
    if (filter.text) setFilter({ ...filter, text: '' })
  }
  const noteOf = (c: Partial<Listed>) => (c.count === undefined ? 'Not added yet' : c.count ? `${c.count} ${c.count === 1 ? 'build' : 'builds'}` : 'No builds yet')
  return (
    <dialog ref={dialog} className="add-character edit-team" onClose={onClose}>
      <form
        className="purchase-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (members.length) void onSave({ ...team, name: name.trim() || team.name, members, elements: Object.fromEntries(Object.entries(elements).filter(([m]) => members.includes(m))) })
        }}
        onKeyDown={(e) => {
          // Enter in the search picks the only one left, so a team can be typed without the mouse. Elsewhere it saves.
          if (e.key !== 'Enter' || (e.target as HTMLInputElement).type !== 'search') return
          e.preventDefault()
          if (shown.length === 1) pick(shown[0])
        }}
      >
        <div className="form-head">
          <h2>{isNew ? 'New team' : 'Edit team'}</h2>
          <button type="button" className="icon" onClick={onClose} aria-label="Close">
            ✕
          </button>
        </div>
        <div className="team-picked">
          <label>
            Team name
            <input value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="picked-members" role="group" aria-label="Members">
            <SortableCards
              noGrip
              className="picked-order"
              onReorder={setMembers}
              cards={members.map((m) => find(m, elements[m])).map((c) => ({
                id: c.name,
                name: c.name,
                card: (
                  <button type="button" style={elementStyle(c)} aria-label={`Remove ${shownName(c, game.cfg)}`} aria-description="Arrow keys move" title={`${shownName(c, game.cfg)}: click to remove, drag to move`} onClick={() => setMembers(members.filter((m) => m !== c.name))}>
                    <Portrait game={game} character={c} />
                  </button>
                ),
              }))}
            />
            {Array.from({ length: size - members.length }, (_, i) => (
              <span key={i} className="open-place" />
            ))}
          </div>
        </div>
        <CharacterFilters game={game} list={list} filter={filter} onChange={setFilter} placeholder={`Search ${onlyOwn ? 'your' : 'all'} ${game.cfg.words.characters}`}>
          <SortPicker gameId={game.gameId} />
          {roster.length > 0 && (
            <button type="button" role="switch" aria-checked={addedOnly} className="switch" onClick={() => void setGameSetting(game.gameId, 'addedOnly', !addedOnly)}>
              Show only added {game.cfg.words.characters}
              <span className="track" aria-hidden="true" />
            </button>
          )}
        </CharacterFilters>
        <div className="character-tiles">
          {shown.map((c) => {
            const on = members.includes(c.name)
            return <CharacterTile key={c.name} game={game} character={on ? find(c.name, elements[c.name]) : c} note={noteOf(c)} picked={on} disabled={!on && members.length >= size} onClick={() => pick(c)} />
          })}
          {!shown.length && <p className="hint">{onlyOwn ? `None of your ${game.cfg.words.characters} match.` : 'Nobody matches.'}</p>}
        </div>
        <div className="recruit-actions">
          <button className="primary" disabled={!members.length}>
            Save team
          </button>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          {!isNew && (
            <button type="button" className="danger" onClick={onDelete}>
              Delete team…
            </button>
          )}
        </div>
      </form>
    </dialog>
  )
}
