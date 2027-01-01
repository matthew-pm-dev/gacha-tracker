import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { similarNames } from '../calc/gear'
import { factsOf, ownerOf, pieceKey, type PieceFacts } from '../calc/loadouts'
import { learnRecommended } from '../db/loadouts'
import type { GearPiece, Loadout } from '../db/types'
import { canShareScreen } from '../lib/screen'
import { sounds } from '../lib/sounds'
import type { GearState, SeenPiece } from './gearReader'
import { FloatSlots, PieceBox, PieceCard } from './GearPieces'
import { GearStatus } from './GearStatus'
import { AddSetDialog, AddSetOverlay, AddUnknown } from './AddSet'
import { pieceName, pieceRead, readingProblem, slotColumns, type GearGame, type GearMessage, pieceRow, theSlot } from './gearText'
import type { GearScreen } from './useGearScreen'
import { useUnknownPiece } from './useUnknownPiece'

/** Changes one piece of a build: for one read off the game, or one that's in another build already. */
export function SwapPiece({ game, character, slot, old, saved, usedIn, build, screen, onUse, onRemove, onCancel }: {
  game: GearGame
  character: string
  slot: string
  old?: GearPiece
  saved: GearPiece[]
  usedIn: (id: string) => Loadout[]
  /** The build's id. */
  build: string
  screen: GearScreen
  onUse: (piece: PieceFacts) => Promise<void>
  onRemove: () => Promise<void>
  onCancel: () => void
}) {
  const { work } = screen
  const label = (id: string) => game.cfg.slots.find((s) => s.id === id)?.label ?? id
  const [chosen, setChosen] = useState<PieceFacts | null>(null)
  const [text, setText] = useState('')
  const compare = useRef<HTMLDivElement>(null)
  const [message, setMessage] = useState<GearMessage>({ title: `Click the new ${label(slot)}`, text: `In the game, open ${character}'s ${game.cfg.words.pieces}, then the screen for switching them.` })

  const unknown = useUnknownPiece(game, screen.floating, setMessage)
  const onState = useEffectEvent((s: GearState) => {
    if (s.kind === 'answered') unknown.clear()
    const problem = readingProblem(game.cfg, s)
    if (!problem) return
    setChosen(null)
    sounds.problem()
    setMessage(problem)
  })
  const onDetails = useEffectEvent((p: SeenPiece) => {
    if (!p.details?.final) return
    if (unknown.take(p)) return setChosen(null)
    const read = pieceRead(p)
    const problem: GearMessage | null =
      'problem' in read
        ? read.problem
        : read.piece.slot !== slot
          ? { title: 'Another slot', text: `This is ${theSlot(game.cfg, read.piece.slot, 'a')}. Go to ${theSlot(game.cfg, slot)}.`, look: 'warn' }
          : old && pieceKey(read.piece) === pieceKey(old)
            ? { title: 'The same one', text: 'This one is in the build already. Click the one you want instead.' }
            : null
    if (problem) {
      setChosen(null)
      if (problem.look) sounds.problem()
      return setMessage(problem)
    }
    if (!('piece' in read)) return
    // Only on their own piece it's sure whose screen is open. Where the game doesn't say who wears it, it has to be theirs.
    if (p.details.own && (game.cfg.wearerHidden || similarNames(p.details.wornBy, character)) && p.recommended) void learnRecommended(game.gameId, character, p.recommended, game.element)
    sounds.next()
    setChosen(read.piece)
    setMessage({ title: '✓ Read', text: 'Press “Use this one” on the page, or click another one.', look: 'match' })
  })
  useEffect(() => work({ kind: 'keep' }, { onState: (s) => onState(s), onDetails: (p) => onDetails(p) }), [work])

  const wanted = text.trim().toLowerCase()
  // By set, then main stat: a list to look something up in, not advice.
  const sorted = [...saved].sort((a, b) => a.set.localeCompare(b.set) || a.main.localeCompare(b.main))
  const shown = sorted.filter((p) => [p.set, pieceName(game, p), ...usedIn(p.id).flatMap((l) => [ownerOf(l), l.name])].some((t) => t.toLowerCase().includes(wanted)))
  return (
    <>
      <GearStatus words={game.cfg.words} screen={screen} beta={game.beta} message={message} floatButton={<AddUnknown one={game.cfg.numbered} pieces={unknown} place="overlay" />} floatForm={unknown.adding?.place === 'overlay' && <AddSetOverlay game={game} pieces={unknown} />} slots={<FloatSlots game={game} slots={[{ slot, piece: chosen ?? old, look: chosen ? 'done' : undefined, mark: chosen ? 'new' : old && 'now', substats: true }]} />}>
        <AddUnknown one={game.cfg.numbered} pieces={unknown} place="page" />
      </GearStatus>
      <AddSetDialog game={game} pieces={unknown} />
      <div className="swap" ref={compare}>
        <div>
          <h3>Now</h3>
          {old ? (
            <div className="now-card">
              <PieceCard game={game} piece={old} used={usedIn(old.id)} here={build} />
              <button type="button" className="icon" aria-label="Remove it from this build" title="Remove it from this build" onClick={() => void onRemove()}>
                ✕
              </button>
            </div>
          ) : (
            <p className="hint">Nothing in this slot yet.</p>
          )}
        </div>
        <div>
          <h3>New</h3>
          {chosen ? (
            <>
              <PieceCard game={game} piece={chosen} />
              <button type="button" className="primary" onClick={() => void onUse(chosen)}>
                Use this one
              </button>
            </>
          ) : (
            <p className="hint">Click it in the game{saved.length > 0 && ', or pick a saved one below'}.</p>
          )}
        </div>
      </div>
      {saved.length > 0 && (
        <details className="swap-saved" open={!canShareScreen()}>
          <summary>Pick one you already saved ({saved.length})</summary>
          {saved.length > 5 && <input type="search" className="swap-search" value={text} placeholder={`Search by set, ${game.cfg.words.character} or build`} aria-label={`Search by set, ${game.cfg.words.character} or build`} onChange={(e) => setText(e.target.value)} />}
          <div className={pieceRow(game.cfg)} style={slotColumns(game.cfg)}>
            {shown.map((p) => (
              <PieceBox
                key={p.id}
                game={game}
                piece={p}
                used={usedIn(p.id)}
                title="pick"
                onClick={() => {
                  setChosen(factsOf(p))
                  compare.current?.scrollIntoView({ block: 'nearest' })
                }}
              />
            ))}
          </div>
          {!shown.length && <p className="hint">No {game.cfg.words.piece} matches.</p>}
        </details>
      )}
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </>
  )
}
