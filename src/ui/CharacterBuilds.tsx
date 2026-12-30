import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { betaName } from '../calc/beta'
import { copyName, factsOf, ownerOf, setCounts, sortBuilds, type PieceFacts, type SharedChange } from '../calc/loadouts'
import { addToRoster, applyShared, deleteLoadout, duplicateLoadout, orderLoadouts, removePiece, renameLoadout, restoreLoadout, saveLoadout, setLook } from '../db/loadouts'
import { tagBuild, tagPieces } from '../db/beta'
import type { GearPiece, Loadout, RosterEntry } from '../db/types'
import { canShareScreen } from '../lib/screen'
import { gearArt } from '../games/gear/art'
import { ElementPicker, LookPicker } from './AdaptiveCharacter'
import { withArt } from './artBackground'
import { Portrait, ProfileArt } from './CharacterTiles'
import { EquipBuild } from './EquipBuild'
import { EmptySlot, GoodSubstats, PieceBox } from './GearPieces'
import { staysLive } from './betaText'
import { canUse, elementStyle, isKnown, pieceName, setName, type GearGame, type RosterCharacter } from './gearText'
import { setNotice } from './notices'
import { OverlaySwitch, ShareButton } from './GearStatus'
import { RemoveCharacter } from './RemoveCharacter'
import { SaveBuild } from './SaveBuild'
import { SortableCards } from './SortableCards'
import { SwapPiece } from './SwapPiece'
import { UndoBar } from './UndoBar'
import type { GearScreen } from './useGearScreen'

type Open = { kind: 'save' } | { kind: 'edit'; id: string } | { kind: 'equip'; id: string } | { kind: 'swap'; id: string; slot: string }

/** One character's builds, and saving, equipping and changing them. `builds`: everyone's. `team`: the team they were opened from, to go on to the others.
 * A character who can change their element has builds for each: only the ones of `character.element` are listed. */
export function CharacterBuilds({ game: base, known, hidden, character, onElement, builds, gear, screen, team, teamLinks, backTo, onBack }: {
  game: GearGame
  /** What's kept about them. */
  known?: RosterEntry
  /** Their builds that aren't shown (calc/advanced.ts). They go when the character is removed. */
  hidden: Loadout[]
  character: RosterCharacter
  onElement: (element: string) => Promise<void>
  builds: Loadout[]
  gear: Map<string, GearPiece>
  screen: GearScreen
  team?: ReactNode
  /** Without `team`: ways to the teams they're in. */
  teamLinks?: ReactNode
  /** Where `onBack` goes. */
  backTo: string
  onBack: () => void
}) {
  const { gameId, cfg } = base
  const [open, setOpen] = useState<Open | null>(null)
  const [naming, setNaming] = useState<{ build: Loadout; duplicate: boolean } | null>(null)
  const [shared, setShared] = useState<SharedChange[]>([])
  const [deleted, setDeleted] = useState<{ loadout: Loadout; pieces: GearPiece[]; slot?: string } | null>(null)
  const all = builds.filter((b) => b.character === character.name)
  const { adaptive } = character
  // Builds saved before the app asked for the element are kept apart until the player says which it is.
  const [showLoose, setShowLoose] = useState(false)
  const loose = adaptive ? all.filter((b) => !b.element) : []
  const element = adaptive && !(showLoose && loose.length) ? character.element : undefined
  const own = sortBuilds(adaptive ? all.filter((b) => b.element === element) : all, base.beta)
  const title = ownerOf({ character: character.name, element })
  const game: GearGame = { ...base, element, recommended: adaptive ? Object.fromEntries(adaptive.goodSubstats.map((id) => [id, true])) : known?.recommended }
  const knowsGood = Object.values(game.recommended ?? {}).some((r) => r)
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
  /** Changes one artifact's tag, or says why not. */
  const tag = async (piece: GearPiece) => {
    const live = await tagPieces([piece.id], !piece.beta)
    if (live.length) setNotice(staysLive(pieceName(game, piece), live))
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
  const card = gearArt(gameId, 'cards', character.name)
  const otherLook = character.look && adaptive?.looks.find((l) => l !== character.look)
  return (
    <section className="builds character-page" style={{ ...elementStyle({ ...character, element: adaptive ? element : character.element }), '--card-color': cfg.colors[character.name] } as CSSProperties}>
      <p>
        <button type="button" className="link" onClick={open ? close : onBack}>
          ← {open ? `${character.name}'s builds` : backTo}
        </button>
      </p>
      {team}
      <header {...withArt(open && !card ? 'character-head small' : 'character-head', card)}>
        {card && gearArt(gameId, 'profiles', character.name) ? <ProfileArt game={game} name={character.name} /> : <Portrait game={game} character={character} />}
        <div className="who">
          <h2>{open?.kind === 'save' ? `New build for ${title}` : opened ? `${{ equip: 'Equip', edit: 'Edit', swap: 'Swap', save: '' }[open!.kind]}: ${opened.name}` : character.name}</h2>
          {game.beta && <span className="beta-tag">Beta mode</span>}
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
            + Add build
          </button>
        )}
      </header>
      {!open && teamLinks}
      {!open && adaptive && !character.look && <LookPicker game={game} character={character} onPick={(look) => void setLook(gameId, character.name, look)} />}
      {!open && adaptive && (
        <ElementPicker
          game={game}
          character={character}
          builds={all}
          current={element}
          onPick={(e) => {
            setShared([])
            setShowLoose(!e)
            if (e) void onElement(e)
          }}
        />
      )}
      {!open && adaptive && !element && (
        <p>{loose.length ? `These were saved before builds had an element. “Name & element” puts one under the right element.` : `${character.name} has builds for each element. Pick one to see its builds or add one.`}</p>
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
        <EquipBuild key={opened.id} game={game} character={character.name} pieces={usable(Object.values(piecesOf(opened)))} screen={screen} onSwap={(slot) => start({ kind: 'swap', id: opened.id, slot }, false)} onDone={close} />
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
            {shared.length === 1 ? 'The artifact you replaced is' : `${shared.length} artifacts you replaced are`} also in {[...new Set(shared.flatMap((c) => c.in.map((l) => `${ownerOf(l)}: ${l.name}`)))].join(', ')}. Use the new {shared.length === 1 ? 'one' : 'ones'} there too?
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
          onReorder={(ids) => void orderLoadouts(ids)}
          cards={own.map((b) => {
            const pieces = piecesOf(b)
            const have = Object.values(pieces).filter((p) => p !== undefined)
            // A beta build is only for looking at while beta mode is off.
            const off = !!b.beta && !game.beta
            const ready = usable(have)
            const card = (
              <article className={`build${b.beta ? ' beta' : ''}${off ? ' off' : ''}`}>
                <div className="build-head">
                  <div>
                    <b>{b.name}</b> {b.beta && <span className="beta-tag">Beta</span>}
                    <small>
                      {setCounts(have.map((p) => ({ set: setName(game, p.set) }))).map(([set, n]) => `${n} ${set}`).join(' + ')}
                      {have.length < cfg.slots.length && ` (${have.length} of ${cfg.slots.length} slots)`}
                    </small>
                  </div>
                  <div className="build-buttons">
                    {canShareScreen() && !off && ready.length > 0 && (
                      <button type="button" className="primary" onClick={() => start({ kind: 'equip', id: b.id }, false)}>
                        Equip
                      </button>
                    )}
                    {canShareScreen() && !off && (
                      <button type="button" title="Change several artifacts by clicking them in the game" onClick={() => start({ kind: 'edit', id: b.id }, true)}>
                        Edit
                      </button>
                    )}
                    <button type="button" onClick={() => setNaming({ build: b, duplicate: false })}>
                      {adaptive ? 'Name & element' : 'Rename'}
                    </button>
                    <button type="button" onClick={() => setNaming({ build: b, duplicate: true })}>
                      Duplicate
                    </button>
                    {(game.beta || b.beta) && (
                      <button type="button" title={b.beta ? 'The build and its artifacts become live ones' : "Tags the build, and its artifacts that aren't in a live build"} onClick={() => void tagBuild(b, !b.beta)}>
                        {b.beta ? 'Make live' : 'Tag as beta'}
                      </button>
                    )}
                    <button type="button" className="danger" onClick={async () => setDeleted(await deleteLoadout(b))}>
                      Delete
                    </button>
                  </div>
                </div>
                <div className="piece-row">
                  {cfg.slots.map(({ id: slot, label }) => {
                    const piece = pieces[slot]
                    const swap = () => start({ kind: 'swap', id: b.id, slot }, false)
                    return piece ? (
                      <PieceBox key={slot} game={game} piece={piece} used={usedIn(piece.id)} here={b.id} title={off ? undefined : 'swap'} swap={!off} onClick={off ? undefined : swap} onTag={b.beta && !off ? () => tag(piece) : undefined} />
                    ) : (
                      <EmptySlot key={slot} game={game} slot={slot} onClick={off ? undefined : swap}>
                        {off ? label : `Add ${label}`}
                      </EmptySlot>
                    )
                  })}
                </div>
                <GoodSubstats game={game} pieces={ready} />
                {off ? <p className="hint">From the beta. Turn on beta mode to use it.</p> : have.some((p) => isKnown(game, p.set) && !canUse(game, p)) && <p className="hint">Artifacts from the beta can't be equipped while beta mode is off.</p>}
                {have.some((p) => !isKnown(game, p.set)) && <p className="hint">Artifacts of an unknown set can't be equipped. Click one to replace it, or put them in a set under “Custom sets” on the first page.</p>}
              </article>
            )
            return { id: b.id, name: b.name || 'build', card }
          })}
        />
      )}
      {!open && own.length > 0 && (
        <p className="hint">
          Click an artifact to swap it for another one. In brackets: how many rolls went into a substat.
          {knowsGood ? (
            <>
              {' '}
              <span className="good-stat">Gold</span>: {adaptive ? 'good for' : 'the game recommends it for'} {character.name}, and the line under a build adds those up.
            </>
          ) : (
            canShareScreen() && ` The next time you equip or swap something here, the app sees which substats the game recommends for ${character.name}, and adds those up under each build.`
          )}
        </p>
      )}
      {!open && !own.length && (!adaptive || element) && (
        <>
          <p>No {element && `${element} `}builds yet. “Add build” reads what {character.name} is wearing off your screen: you share the game's window and click through the artifact slots. The picture never leaves your device. The game has to be in English.</p>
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
          title={naming.duplicate ? `Duplicate “${naming.build.name}”` : adaptive ? 'Name and element' : 'Rename build'}
          button={naming.duplicate ? 'Duplicate' : adaptive ? 'Save' : 'Rename'}
          nameFor={(e) => {
            const taken = all.filter((b) => b.element === e).map((b) => b.name)
            if (naming.duplicate && game.beta && !naming.build.beta) return betaName(naming.build.name, taken)
            return naming.duplicate && taken.includes(naming.build.name) ? copyName(naming.build.name, taken) : naming.build.name
          }}
          element={naming.build.element}
          elements={adaptive?.elements}
          onClose={() => setNaming(null)}
          onSave={async (name, e) => {
            await (naming.duplicate ? duplicateLoadout(naming.build, name, e, game.beta) : renameLoadout(naming.build, name, e))
            if (e && !character.element) await onElement(e)
          }}
        />
      )}
      {deleted && (
        <UndoBar change={deleted} ms={10_000} onClose={() => setDeleted(null)}>
          <span>
            {deleted.slot ? `Removed the ${cfg.slots.find((s) => s.id === deleted.slot)?.label} from` : 'Deleted:'} <b>{deleted.loadout.name}</b>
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

/** Asks for a build's name, with one filled in and selected, to type over. `elements`: also which of these it's for, and `nameFor` then suggests a name for each. */
function NameBuild({ title, button, nameFor, element: first, elements, onSave, onClose }: {
  title: string
  button: string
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
            <select value={element ?? ''} onChange={(e) => setElement(e.target.value || undefined)}>
              {!first && <option value="">No element yet</option>}
              {elements.map((e) => (
                <option key={e}>{e}</option>
              ))}
            </select>
          </label>
        )}
        <div className="recruit-actions">
          <button className="primary" disabled={!name.trim()}>
            {button}
          </button>
          <button type="button" onClick={onClose}>
            Cancel
          </button>
        </div>
      </form>
    </dialog>
  )
}
