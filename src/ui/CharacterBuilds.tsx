import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { betaName } from '../calc/beta'
import { attachedFirst, justWorn, orderWithout, sharedInTeam } from '../calc/conflicts'
import type { Team } from '../calc/teams'
import { copyName, factsOf, ownerOf, setCounts, sortBuilds, type PieceFacts, type SharedChange } from '../calc/loadouts'
import { addToRoster, applyShared, deleteLoadout, duplicateLoadout, orderLoadouts, removePiece, renameLoadout, restoreLoadout, saveLoadout, setLook } from '../db/loadouts'
import { tagBuild, tagPieces } from '../db/beta'
import { getGameSetting, getGlobalSetting } from '../db/settings'
import type { GearPiece, Loadout, RosterEntry } from '../db/types'
import { canShareScreen } from '../lib/screen'
import { gearArt } from '../games/gear/art'
import { linkMakesRoom } from '../games/gear/outline'
import { ElementPicker, LookPicker } from './AdaptiveCharacter'
import { withArt } from './artBackground'
import { Portrait, ProfileArt } from './CharacterTiles'
import { EquipBuild } from './EquipBuild'
import { EmptySlot, GoodSubstats, PieceBox } from './GearPieces'
import { staysLive } from './betaText'
import { canUse, capital, elementStyle, isKnown, pieceName, setName, slotColumns, type GearGame, type RosterCharacter, pieceRow, theSlot } from './gearText'
import { setNotice } from './notices'
import { OverlaySwitch, ShareButton } from './GearStatus'
import { refuse } from './refuse'
import { RemoveCharacter } from './RemoveCharacter'
import { SaveBuild } from './SaveBuild'
import { SortableCards } from './SortableCards'
import { SwapPiece } from './SwapPiece'
import { UndoBar } from './UndoBar'
import type { GearScreen } from './useGearScreen'

type Open = { kind: 'save' } | { kind: 'edit'; id: string } | { kind: 'equip'; id: string; taken: Map<string, string>; /** Tells one start from the next. */ run: number } | { kind: 'swap'; id: string; slot: string }

/** One character's builds, and saving, equipping and changing them. `builds`: everyone's. `team`: the team they were opened from, to go on to the others.
 * A character who can change their element has builds for each: only the ones of `character.element` are listed. */
export function CharacterBuilds({ game: base, known, hidden, character, onElement, find, play, builds, gear, screen, team, teamLinks, betaSwitch, backTo, onBack }: {
  game: GearGame
  /** What's kept about them. */
  known?: RosterEntry
  /** Their builds that aren't shown (calc/advanced.ts). They go when the character is removed. */
  hidden: Loadout[]
  character: RosterCharacter
  onElement: (element: string) => Promise<void>
  /** Anyone by name, as they are in the team. */
  find: (name: string) => RosterCharacter
  /** The team they were opened from: which builds are used in it, and who shares artifacts. */
  play?: { team: Team; onAttach: (build: string) => void }
  builds: Loadout[]
  gear: Map<string, GearPiece>
  screen: GearScreen
  team?: ReactNode
  /** Without `team`: ways to the teams they're in. */
  teamLinks?: ReactNode
  /** At the top right, also while saving or equipping: noticing the wrong mode there shouldn't mean starting over. */
  betaSwitch?: ReactNode
  /** Where `onBack` goes. */
  backTo: string
  onBack: () => void
}) {
  const { gameId, cfg } = base
  const [open, setOpen] = useState<Open | null>(null)
  const [naming, setNaming] = useState<Loadout | null>(null)
  const [shared, setShared] = useState<SharedChange[]>([])
  const [deleted, setDeleted] = useState<{ loadout: Loadout; pieces: GearPiece[]; slot?: string } | null>(null)
  const all = builds.filter((b) => b.character === character.name)
  const { adaptive } = character
  const element = adaptive ? character.element : undefined
  const sorted = sortBuilds(adaptive ? all.filter((b) => b.element === element) : all, base.beta)
  // Beta builds aren't used while beta mode is off.
  const inPlay = builds.filter((b) => !b.beta || base.beta)
  const attached = play ? inPlay.filter((b) => play.team.builds?.includes(b.id)).map((b) => b.id) : []
  const own = attachedFirst(sorted, attached)
  const onTop = own.filter((b) => attached.includes(b.id)).map((b) => b.id)
  const title = ownerOf({ character: character.name, element })
  const game: GearGame = { ...base, element, recommended: adaptive ? Object.fromEntries(adaptive.goodSubstats.map((id) => [id, true])) : known?.recommended }
  const names = own.map((b) => b.name)
  const usedIn = (id: string) => builds.filter((b) => Object.values(b.pieces).includes(id))
  const piecesOf = (b: Loadout) => Object.fromEntries(Object.entries(b.pieces).flatMap(([slot, id]) => (gear.has(id) ? [[slot, gear.get(id)!]] : []))) as Record<string, GearPiece | undefined>

  /** Without those of a set that was deleted, and those from the beta when beta mode is off. */
  const usable = (pieces: (GearPiece | undefined)[]) => pieces.filter((p) => p !== undefined && canUse(game, p)) as GearPiece[]

  /** Opens something that reads the game, and asks for the window if it isn't shared yet. */
  const start = (o: Open, ask: boolean) => {
    setShared([])
    setOpen(o)
    if (ask && !screen.sharing && canShareScreen()) void screen.share()
  }
  const close = () => setOpen(null)
  /** Who the artifacts were just put on is looked up once, at the start: it changes with every one that's put on. */
  const equip = async (b: Loadout) => {
    const [list, hours] = await Promise.all([getGameSetting(gameId, 'justEquipped'), getGlobalSetting('wornHours')])
    const taken = justWorn(list, Object.values(b.pieces), character.name, { hours, now: Date.now(), beta: game.beta })
    // A team whose warnings are off says nothing about anyone in it.
    if (play?.team.quiet) for (const [id, name] of taken) if (play.team.members.includes(name)) taken.delete(id)
    start({ kind: 'equip', id: b.id, taken, run: Date.now() }, false)
  }
  const mates = (b: Loadout) => (play && (!b.beta || game.beta) ? sharedInTeam(play.team, b, inPlay) : new Map<string, string[]>())
  /** Changes one artifact's tag, or says why not. */
  const tag = async (piece: GearPiece) => {
    const live = await tagPieces([piece.id], !piece.beta)
    if (live.length) setNotice(staysLive(cfg, pieceName(game, piece), live))
  }
  const store = async (build: { id?: string; name: string }, pieces: PieceFacts[]) => {
    const old = builds.find((b) => b.id === build.id)
    const changes = await saveLoadout(gameId, { ...build, character: character.name, element }, pieces, game.beta)
    await addToRoster(gameId, character.name, game.beta)
    if (game.beta && old && !old.beta) setNotice('Saved as a beta copy. The live build is unchanged.')
    close()
    // Without what the player didn't see: for them, that slot was empty.
    setShared(changes.filter((c) => gear.has(c.from)))
  }

  const opened = open && open.kind !== 'save' ? own.find((b) => b.id === open.id) : undefined
  // Beta mode can be switched halfway through. What was read stays, and the mode when it's saved counts. Equipping starts
  // over, because other artifacts are worn on the other account. A beta build can't go on without beta mode.
  const beta = !!game.beta
  const was = useRef(beta)
  const onSwitch = useEffectEvent(() => {
    if (was.current === beta) return
    was.current = beta
    if (opened?.beta && !beta) {
      close()
      setNotice('Beta mode is off, so the beta build was closed.')
    } else if (opened && open?.kind === 'equip') void equip(opened)
  })
  useEffect(() => onSwitch(), [beta])

  const looks = cfg.looks[character.name]
  const shown = character.look ?? character.name // the Traveler is both twins until one is picked
  const otherLook = character.look && looks?.names.find((l) => l !== character.look)
  const card = gearArt(gameId, 'cards', shown) ?? gearArt(gameId, 'cards', character.name)
  const backdrop = card ? cfg.backdrops?.[character.name] : undefined
  return (
    <section className={`builds character-page${game.beta ? ' beta-mode' : ''}${card ? ' beside-art' : ''}${card && !team && linkMakesRoom(cfg, shown) ? ' link-aside' : ''}${team ? ' in-team' : ''}`} style={{ ...elementStyle({ ...character, element: adaptive ? element : character.element }), '--card-color': cfg.colors[character.name], '--card-dark': backdrop?.dark, '--card-bright': backdrop?.bright, '--room': `${cfg.sticksOut?.[shown]?.room ?? 0}px` } as CSSProperties}>
      <div className="character-top">
        <button type="button" className="link" onClick={open ? close : onBack}>
          <span className="text-sign">←</span> {open ? `${character.name}'s builds` : backTo}
        </button>
        {betaSwitch}
      </div>
      {team}
      <header {...withArt(open && !card ? 'character-head small' : backdrop ? 'character-head cut-out-card' : 'character-head', card)}>
        {card && gearArt(gameId, 'profiles', shown) ? <ProfileArt game={game} name={shown} /> : <Portrait game={game} character={character} />}
        <div className="who">
          <h2>{open?.kind === 'save' ? `New build for ${title}` : opened ? `${{ equip: 'Equip', edit: 'Edit', swap: 'Swap', save: '' }[open!.kind]}: ${opened.name}` : character.name}</h2>
          {!open && <span>{all.length === 1 ? '1 build' : `${all.length} builds`}</span>}
          {!open && character.upcoming && (
            <p className="upcoming-note">
              <span className="upcoming-tag">Upcoming</span> Announced for the next version.
            </p>
          )}
        </div>
        {(open || screen.sharing) && (
          <div className="recruit-actions share-actions">
            <OverlaySwitch screen={screen} />
            <ShareButton screen={screen} />
          </div>
        )}
        {!open && canShareScreen() && (!adaptive || element) && (
          <button type="button" className="primary" onClick={() => start({ kind: 'save' }, true)}>
            <span className="text-sign">+</span> Add build
          </button>
        )}
      </header>
      {!open && teamLinks}
      {!open && looks && !character.look && <LookPicker game={game} character={character} onPick={(look) => void setLook(gameId, character.name, look)} />}
      {!open && adaptive && (
        <ElementPicker
          game={game}
          character={character}
          builds={all}
          current={element}
          onPick={(e) => {
            setShared([])
            void onElement(e)
          }}
        />
      )}
      {!open && adaptive && !element && (
        <p>{character.name} has builds for each {cfg.words.element}. Pick one to see its builds or add one.</p>
      )}

      {open?.kind === 'save' && <SaveBuild game={game} character={character.name} names={names} screen={screen} onSave={(name, pieces) => store({ name }, pieces)} onCancel={close} />}
      {open?.kind === 'edit' && opened && (
        <SaveBuild
          key={opened.id}
          game={game}
          character={character.name}
          names={names}
          edit={{ name: opened.name, pieces: Object.values(piecesOf(opened)).flatMap((p) => (p ? [{ ...factsOf(p), beta: p.beta }] : [])) }}
          screen={screen}
          onSave={(name, pieces) => store({ id: opened.id, name }, pieces)}
          onCancel={close}
        />
      )}
      {open?.kind === 'equip' && opened && (
        <EquipBuild key={open.run} game={game} character={character.name} pieces={usable(Object.values(piecesOf(opened)))} find={find} taken={open.taken} mates={mates(opened)} screen={screen} onSwap={(slot) => start({ kind: 'swap', id: opened.id, slot }, false)} onDone={close} />
      )}
      {open?.kind === 'swap' && opened && (
        <SwapPiece
          key={open.slot}
          game={game}
          character={character.name}
          slot={open.slot}
          old={piecesOf(opened)[open.slot]}
          saved={usable([...gear.values()]).filter((g) => g.slot === open.slot && g.id !== opened.pieces[open.slot])}
          usedIn={usedIn}
          build={opened.id}
          screen={screen}
          onCancel={close}
          onRemove={async () => {
            // In beta mode, the live build keeps it.
            if (game.beta && !opened.beta) return store({ id: opened.id, name: opened.name }, Object.values(piecesOf(opened)).flatMap((p) => (p && p.slot !== open.slot ? [factsOf(p)] : [])))
            const undo = await removePiece(opened, open.slot)
            close()
            setDeleted({ ...undo, slot: open.slot })
          }}
          onUse={(piece) => store({ id: opened.id, name: opened.name }, [...Object.values(piecesOf(opened)).filter((p) => p !== undefined && p.slot !== open.slot).map((p) => factsOf(p!)), piece])}
        />
      )}

      {!open && shared.length > 0 && (
        <div className="gear-status warn">
          <p>
            {shared.length === 1 ? `The ${cfg.words.piece} you replaced is` : `${shared.length} ${cfg.words.pieces} you replaced are`} also in {[...new Set(shared.flatMap((c) => c.in.map((l) => `${ownerOf(l)}: ${l.name}`)))].join(', ')}. Use the new {shared.length === 1 ? 'one' : 'ones'} there too?
          </p>
          <div className="recruit-actions">
            <button
              type="button"
              className="primary"
              onClick={async () => {
                await applyShared(gameId, shared)
                setShared([])
              }}
            >
              Update those too
            </button>
            <button type="button" onClick={() => setShared([])}>
              Leave them
            </button>
          </div>
        </div>
      )}

      {!open && (
        <SortableCards
          className="build-list"
          onReorder={(ids) => void orderLoadouts(orderWithout(sorted.map((b) => b.id), ids, onTop))}
          group={onTop.length ? { ids: onTop, first: true } : { ids: own.filter((b) => b.beta).map((b) => b.id), first: !!game.beta }}
          cards={own.map((b) => {
            const pieces = piecesOf(b)
            const have = Object.values(pieces).filter((p) => p !== undefined)
            // A beta build is only for looking at while beta mode is off.
            const off = !!b.beta && !game.beta
            const ready = usable(have)
            const others = mates(b)
            const used = onTop.includes(b.id)
            const card = (
              <article className={`build${used ? ' used' : ''}${b.beta ? ' beta' : ''}${off ? ' off' : ''}`}>
                <div className="build-head">
                  <div>
                    <BuildName
                      build={b}
                      elements={adaptive?.elements}
                      onSave={async (name, e) => {
                        await renameLoadout(b, name, e)
                        if (e && !character.element) await onElement(e)
                      }}
                    />
                    {b.beta && <span className="beta-tag">Beta</span>}
                    <small>
                      {setCounts(have.map((p) => ({ set: setName(game, p.set) }))).map(([set, n]) => `${n} ${set}`).join(' + ')}
                      {have.length < cfg.slots.length && ` (${have.length} of ${cfg.slots.length} slots)`}
                    </small>
                  </div>
                  <div className="build-buttons">
                    {play && !off && (
                      <button type="button" className={used ? 'attach on' : 'attach'} aria-pressed={used} title={used ? `Click to take it off ${play.team.name}` : `Shows it first in ${play.team.name}, and only compares artifacts with the builds used there`} onClick={() => play.onAttach(b.id)}>
                        {used ? '✓ Used in this team' : 'Use in this team'}
                      </button>
                    )}
                    {canShareScreen() && !off && ready.length > 0 && (
                      <button type="button" className="primary" onClick={() => void equip(b)}>
                        Equip
                      </button>
                    )}
                    {canShareScreen() && !off && (
                      <button type="button" title={`Change several ${cfg.words.pieces} by clicking them in the game`} onClick={() => start({ kind: 'edit', id: b.id }, true)}>
                        Edit
                      </button>
                    )}
                    <button type="button" onClick={() => setNaming(b)}>
                      Duplicate
                    </button>
                    {(game.beta || b.beta) && (
                      <button type="button" title={b.beta ? `The build and its ${cfg.words.pieces} become live ones` : `Tags the build, and its ${cfg.words.pieces} that aren't in a live build`} onClick={() => void tagBuild(b, !b.beta)}>
                        {b.beta ? 'Make live' : 'Tag as beta'}
                      </button>
                    )}
                    <button type="button" className="danger" onClick={async () => setDeleted(await deleteLoadout(b))}>
                      Delete
                    </button>
                  </div>
                </div>
                <div className={pieceRow(cfg)} style={slotColumns(cfg)}>
                  {cfg.slots.map(({ id: slot, label }) => {
                    const piece = pieces[slot]
                    const click = (el: HTMLElement) => (off ? refuse(el, 'Turn on beta mode to change beta builds.') : start({ kind: 'swap', id: b.id, slot }, false))
                    return piece ? (
                      <PieceBox key={slot} game={game} piece={piece} used={usedIn(piece.id)} here={b.id} mates={canUse(game, piece) ? others.get(piece.id)?.map(find) : undefined} title={off ? undefined : 'swap'} swap={!off} onClick={click} onTag={b.beta && !off ? () => tag(piece) : undefined} />
                    ) : (
                      <EmptySlot key={slot} game={game} slot={slot} onClick={click}>
                        {off ? label : `Add ${label}`}
                      </EmptySlot>
                    )
                  })}
                </div>
                <GoodSubstats game={game} pieces={ready} />
                {off ? <p className="hint">From the beta. Turn on beta mode to use it.</p> : have.some((p) => isKnown(game, p.set) && !canUse(game, p)) && <p className="hint">{capital(cfg.words.pieces)} from the beta can't be equipped while beta mode is off.</p>}
                {have.some((p) => !isKnown(game, p.set)) && <p className="hint">{capital(cfg.words.pieces)} of an unknown set can't be equipped. Click one to replace it, or put them in a set under “Custom sets” on the first page.</p>}
              </article>
            )
            return { id: b.id, name: b.name || 'build', card }
          })}
        />
      )}
      {!open && !own.length && (!adaptive || element) && (
        <>
          <p>No {element && `${element} `}builds yet. “Add build” reads what {character.name} is wearing off your screen: you share the game's window and click through the {cfg.words.piece} slots. The picture never leaves your device. The game has to be in English.</p>
          {!canShareScreen() && <p className="hint">This browser can't share a window, so builds have to be made on a computer.</p>}
        </>
      )}

      {!open && (
        <RemoveCharacter gameId={gameId} character={character.name} builds={all} hidden={hidden} onRemoved={onBack}>
          {otherLook && (
            <button type="button" className="link" onClick={() => void setLook(gameId, character.name, otherLook)}>
              Switch to {otherLook}
            </button>
          )}
        </RemoveCharacter>
      )}

      {naming && (
        <NameBuild
          title={`Duplicate “${naming.name}”`}
          nameFor={(e) => {
            const taken = all.filter((b) => b.element === e).map((b) => b.name)
            if (game.beta && !naming.beta) return betaName(naming.name, taken)
            return taken.includes(naming.name) ? copyName(naming.name, taken) : naming.name
          }}
          element={naming.element}
          elements={adaptive?.elements}
          onClose={() => setNaming(null)}
          onSave={async (name, e) => {
            await duplicateLoadout(naming, name, e, game.beta)
            if (e && !character.element) await onElement(e)
          }}
        />
      )}
      {deleted && (
        <UndoBar change={deleted} ms={10_000} onClose={() => setDeleted(null)}>
          <span>
            {deleted.slot ? `Removed ${theSlot(cfg, deleted.slot)} from` : 'Deleted:'} <b>{deleted.loadout.name}</b>
          </span>
          <button
            type="button"
            className="link"
            onClick={async () => {
              await restoreLoadout(deleted)
              setDeleted(null)
            }}
          >
            Undo
          </button>
        </UndoBar>
      )}
    </section>
  )
}

/** A build's name, with a pencil that turns it into a text field on the spot. Enter, the checkmark or leaving the field saves, Escape doesn't.
 * `elements`: also which of these it's for. */
function BuildName({ build, elements, onSave }: { build: Loadout; elements?: string[]; onSave: (name: string, element?: string) => Promise<void> }) {
  const [draft, setDraft] = useState<{ name: string; element?: string } | null>(null)
  const box = useRef<HTMLInputElement>(null)
  const pencil = useRef<HTMLButtonElement>(null)
  const editing = draft !== null
  useEffect(() => {
    if (editing) box.current?.select()
  }, [editing])
  /** `keyboard`: back to the pencil, or the focus would be lost with the field. */
  const finish = async (save: boolean, keyboard: boolean) => {
    if (!draft) return
    const name = draft.name.trim() || build.name
    if (save && (name !== build.name || draft.element !== build.element)) await onSave(name, draft.element)
    setDraft(null)
    if (keyboard) requestAnimationFrame(() => pencil.current?.focus())
  }
  if (!draft) {
    return (
      <>
        <b>{build.name}</b>
        <button ref={pencil} type="button" className="icon rename" aria-label={`${elements ? 'Change name or element of' : 'Rename'} ${build.name}`} title={elements ? 'Name and element' : 'Rename'} onClick={() => setDraft({ name: build.name, element: build.element })}>
          <svg viewBox="0 0 24 24" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19zM14.5 6l3.5 3.5" />
          </svg>
        </button>
      </>
    )
  }
  return (
    <span
      className="name-edit"
      // Going to another window, like the game, keeps the field open: it's still the active element then.
      onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && document.activeElement !== e.target && void finish(true, false)}
      onKeyDown={(e) => {
        // Enter also picks a word while typing Japanese or Chinese.
        if (e.nativeEvent.isComposing || (e.key !== 'Enter' && e.key !== 'Escape')) return
        e.preventDefault()
        void finish(e.key === 'Enter', true)
      }}
    >
      <input ref={box} aria-label="Build name" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
      {elements && (
        <select aria-label="Element" value={draft.element} onChange={(e) => setDraft({ ...draft, element: e.target.value })}>
          {elements.map((e) => (
            <option key={e}>{e}</option>
          ))}
        </select>
      )}
      <button type="button" className="primary" aria-label="Save name" title="Save" onClick={() => void finish(true, true)}>
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7" />
        </svg>
      </button>
    </span>
  )
}

/** Asks for the name of a duplicate, with one filled in and selected, to type over. `elements`: also which of these it's for, and `nameFor` then suggests a name for each. */
function NameBuild({ title, nameFor, element: first, elements, onSave, onClose }: {
  title: string
  nameFor: (element?: string) => string
  element?: string
  elements?: string[]
  onSave: (name: string, element?: string) => Promise<void>
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const box = useRef<HTMLInputElement>(null)
  const [typed, setTyped] = useState<string | null>(null)
  const [element, setElement] = useState(first)
  const name = typed ?? nameFor(element)
  useEffect(() => {
    dialog.current?.showModal()
    box.current?.select()
  }, [])
  return (
    <dialog ref={dialog} className="name-build" onClose={onClose}>
      <form
        className="purchase-form"
        onSubmit={async (e) => {
          e.preventDefault()
          if (!name.trim()) return
          await onSave(name.trim(), element)
          onClose()
        }}
      >
        <h2>{title}</h2>
        <label>
          Build name
          <input ref={box} value={name} onChange={(e) => setTyped(e.target.value)} />
        </label>
        {elements && (
          <label>
            Element
            <select value={element} onChange={(e) => setElement(e.target.value)}>
              {elements.map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
          </label>
        )}
        <div className="recruit-actions">
          <button className="primary" disabled={!name.trim()}>
            Duplicate
          </button>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  )
}
