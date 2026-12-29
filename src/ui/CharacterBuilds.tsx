import { useEffect, useRef, useState, type ReactNode } from 'react'
import { copyName, factsOf, setCounts, sortBuilds, type PieceFacts, type SharedChange } from '../calc/loadouts'
import { addToRoster, applyShared, deleteLoadout, duplicateLoadout, orderLoadouts, renameLoadout, restoreLoadout, saveLoadout } from '../db/loadouts'
import type { GearPiece, Loadout } from '../db/types'
import { canShareScreen } from '../lib/screen'
import { Portrait } from './CharacterTiles'
import { EquipBuild } from './EquipBuild'
import { EmptySlot, GoodSubstats, PieceBox } from './GearPieces'
import { elementStyle, type GearGame, type RosterCharacter } from './gearText'
import { OverlaySwitch, ShareButton } from './GearStatus'
import { RemoveCharacter } from './RemoveCharacter'
import { SaveBuild } from './SaveBuild'
import { SortableCards } from './SortableCards'
import { SwapPiece } from './SwapPiece'
import { UndoBar } from './UndoBar'
import type { GearScreen } from './useGearScreen'

type Open = { kind: 'save' } | { kind: 'equip'; id: string } | { kind: 'swap'; id: string; slot: string }

/** One character's builds, and saving, equipping and changing them. `builds`: everyone's. `team`: the team they were opened from, to go on to the others. */
export function CharacterBuilds({ game, character, builds, gear, screen, team, backTo, onBack }: {
  game: GearGame
  character: RosterCharacter
  builds: Loadout[]
  gear: Map<string, GearPiece>
  screen: GearScreen
  team?: ReactNode
  /** Where `onBack` goes. */
  backTo: string
  onBack: () => void
}) {
  const { gameId, cfg } = game
  const [open, setOpen] = useState<Open | null>(null)
  const [naming, setNaming] = useState<{ build: Loadout; duplicate: boolean } | null>(null)
  const [shared, setShared] = useState<SharedChange[]>([])
  const [deleted, setDeleted] = useState<{ loadout: Loadout; pieces: GearPiece[] } | null>(null)
  const own = sortBuilds(builds.filter((b) => b.character === character.name))
  const knowsGood = Object.values(game.recommended ?? {}).some((r) => r)
  const names = own.map((b) => b.name)
  const usedIn = (id: string) => builds.filter((b) => Object.values(b.pieces).includes(id))
  const piecesOf = (b: Loadout) => Object.fromEntries(Object.entries(b.pieces).flatMap(([slot, id]) => (gear.has(id) ? [[slot, gear.get(id)!]] : []))) as Record<string, GearPiece | undefined>

  /** Opens something that reads the game, and asks for the window if it isn't shared yet. */
  const start = (o: Open, ask: boolean) => {
    setShared([])
    setOpen(o)
    if (ask && !screen.sharing && canShareScreen()) void screen.share()
  }
  const close = () => setOpen(null)
  const store = async (build: { id?: string; name: string }, pieces: PieceFacts[]) => {
    const changes = await saveLoadout(gameId, { ...build, character: character.name }, pieces)
    await addToRoster(gameId, character.name)
    close()
    setShared(changes)
  }

  const opened = open && open.kind !== 'save' ? own.find((b) => b.id === open.id) : undefined
  return (
    <section className="builds" style={elementStyle(character)}>
      <p>
        <button type="button" className="link" onClick={open ? close : onBack}>
          ← {open ? `${character.name}'s builds` : backTo}
        </button>
      </p>
      {team}
      <header className={open ? 'character-head small' : 'character-head'}>
        <Portrait game={game} character={character} />
        <div className="who">
          <h2>{open?.kind === 'save' ? `New build for ${character.name}` : opened ? `${open!.kind === 'equip' ? 'Equip' : 'Swap'}: ${opened.name}` : character.name}</h2>
          {!open && <span>{own.length === 1 ? '1 build' : `${own.length} builds`}</span>}
        </div>
        {(open || screen.sharing) && (
          <div className="recruit-actions share-actions">
            <OverlaySwitch screen={screen} />
            <ShareButton screen={screen} />
          </div>
        )}
        {!open && canShareScreen() && (
          <button type="button" className="primary" onClick={() => start({ kind: 'save' }, true)}>
            + Add build
          </button>
        )}
      </header>

      {open?.kind === 'save' && <SaveBuild game={game} character={character.name} names={names} screen={screen} onSave={(name, pieces) => store({ name }, pieces)} onCancel={close} />}
      {open?.kind === 'equip' && opened && (
        <EquipBuild key={opened.id} game={game} character={character.name} pieces={Object.values(piecesOf(opened)).filter((p) => p !== undefined)} screen={screen} onSwap={(slot) => start({ kind: 'swap', id: opened.id, slot }, false)} onDone={close} />
      )}
      {open?.kind === 'swap' && opened && (
        <SwapPiece
          key={open.slot}
          game={game}
          character={character.name}
          slot={open.slot}
          old={piecesOf(opened)[open.slot]}
          saved={[...gear.values()].filter((g) => g.slot === open.slot && g.id !== opened.pieces[open.slot])}
          usedIn={usedIn}
          build={opened.id}
          screen={screen}
          onCancel={close}
          onUse={(piece) => store({ id: opened.id, name: opened.name }, [...Object.values(piecesOf(opened)).filter((p) => p !== undefined && p.slot !== open.slot).map((p) => factsOf(p!)), piece])}
        />
      )}

      {!open && shared.length > 0 && (
        <div className="gear-status warn">
          <p>
            {shared.length === 1 ? 'The artifact you replaced is' : `${shared.length} artifacts you replaced are`} also in {[...new Set(shared.flatMap((c) => c.in.map((l) => `${l.character}: ${l.name}`)))].join(', ')}. Use the new {shared.length === 1 ? 'one' : 'ones'} there too?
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
            const card = (
              <article className="build">
                <div className="build-head">
                  <div>
                    <b>{b.name}</b>
                    <small>
                      {setCounts(have).map(([set, n]) => `${n} ${set}`).join(' + ')}
                      {have.length < cfg.slots.length && ` (${have.length} of ${cfg.slots.length} slots)`}
                    </small>
                  </div>
                  <div className="build-buttons">
                    {canShareScreen() && have.length > 0 && (
                      <button type="button" className="primary" onClick={() => start({ kind: 'equip', id: b.id }, false)}>
                        Equip
                      </button>
                    )}
                    <button type="button" onClick={() => setNaming({ build: b, duplicate: false })}>
                      Rename
                    </button>
                    <button type="button" onClick={() => setNaming({ build: b, duplicate: true })}>
                      Duplicate
                    </button>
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
                      <PieceBox key={slot} game={game} piece={piece} used={usedIn(piece.id)} here={b.id} title="swap" swap onClick={swap} />
                    ) : (
                      <EmptySlot key={slot} game={game} slot={slot} onClick={swap}>
                        Add {label}
                      </EmptySlot>
                    )
                  })}
                </div>
                <GoodSubstats game={game} pieces={have} />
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
              <span className="good-stat">Gold</span>: the game recommends it for {character.name}, and the line under a build adds those up.
            </>
          ) : (
            canShareScreen() && ` The next time you equip or swap something here, the app sees which substats the game recommends for ${character.name}, and adds those up under each build.`
          )}
        </p>
      )}
      {!open && !own.length && (
        <>
          <p>No builds yet. “Add build” reads what {character.name} is wearing off your screen: you share the game's window and click through the artifact slots. The picture never leaves your device. The game has to be in English.</p>
          {!canShareScreen() && <p className="hint">This browser can't share a window, so builds have to be made on a computer.</p>}
        </>
      )}

      {!open && <RemoveCharacter gameId={gameId} character={character.name} builds={own} onRemoved={onBack} />}

      {naming && (
        <NameBuild
          title={naming.duplicate ? `Duplicate “${naming.build.name}”` : 'Rename build'}
          button={naming.duplicate ? 'Duplicate' : 'Rename'}
          name={naming.duplicate ? copyName(naming.build.name, names) : naming.build.name}
          onClose={() => setNaming(null)}
          onSave={(name) => (naming.duplicate ? duplicateLoadout(naming.build, name) : renameLoadout(naming.build.id, name))}
        />
      )}
      {deleted && (
        <UndoBar change={deleted} ms={10_000} onClose={() => setDeleted(null)}>
          <span>
            Deleted: <b>{deleted.loadout.name}</b>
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

/** Asks for a build's name, with one filled in and selected, to type over. */
function NameBuild({ title, button, name: first, onSave, onClose }: { title: string; button: string; name: string; onSave: (name: string) => Promise<void>; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const box = useRef<HTMLInputElement>(null)
  const [name, setName] = useState(first)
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
          await onSave(name.trim())
          onClose()
        }}
      >
        <h2>{title}</h2>
        <label>
          Build name
          <input ref={box} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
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
