import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { similarNames } from '../calc/gear'
import type { UnknownPiece } from '../calc/customsets'
import { factsOf, ownerOf, pieceKey, type PieceFacts } from '../calc/loadouts'
import { learnRecommended } from '../db/loadouts'
import { useGlobalSetting } from '../db/settings'
import type { GearPiece, Loadout } from '../db/types'
import { canShareScreen } from '../lib/screen'
import { sounds } from '../lib/sounds'
import type { GearState, SeenPiece } from './gearReader'
import { FloatSlots, PieceBox, PieceCard } from './GearPieces'
import { GearStatus } from './GearStatus'
import { AddUnknown, CustomSets } from './CustomSets'
import { pieceName, pieceRead, readingProblem, SET_SAVED, unknownMessage, unknownPiece, type GearGame, type GearMessage } from './gearText'
import type { GearScreen } from './useGearScreen'

/** Changes one piece of a build: for one read off the game, or one that's in another build already. */
export function SwapPiece({ game, character, slot, old, saved, usedIn, build, screen, onUse, onCancel }: {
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
  onCancel: () => void
}) {
  const { work } = screen
  const label = (id: string) => game.cfg.slots.find((s) => s.id === id)?.label ?? id
  const [chosen, setChosen] = useState<PieceFacts | null>(null)
  const [text, setText] = useState('')
  const compare = useRef<HTMLDivElement>(null)
  const [message, setMessage] = useState<GearMessage>({ title: `Click the new ${label(slot)}`, text: `In the game, open ${character}'s artifacts, then the screen for switching them.` })

  const advanced = useGlobalSetting('advanced')
  /** The one open in the game, when the app doesn't know it, and the one being added. */
  const [unknown, setUnknown] = useState<UnknownPiece | null>(null)
  const [adding, setAdding] = useState<UnknownPiece | null>(null)

  const onState = useEffectEvent((s: GearState) => {
    if (s.kind === 'answered') setUnknown(null)
    const problem = readingProblem(s)
    if (!problem) return
    sounds.problem()
    setMessage(problem)
  })
  const onDetails = useEffectEvent((p: SeenPiece) => {
    if (!p.details?.final) return
    const notKnown = advanced ? unknownPiece(p) : null
    setUnknown(notKnown)
    if (notKnown) {
      sounds.problem()
      return setMessage(unknownMessage(notKnown))
    }
    const read = pieceRead(p)
    const problem: GearMessage | null =
      'problem' in read
        ? read.problem
        : read.piece.slot !== slot
          ? { title: 'Another slot', text: `This is a ${label(read.piece.slot)}. Go to the ${label(slot)}.`, look: 'warn' }
          : old && pieceKey(read.piece) === pieceKey(old)
            ? { title: 'The same one', text: 'This one is in the build already. Click the one you want instead.' }
            : null
    if (problem) {
      if (problem.look) sounds.problem()
      return setMessage(problem)
    }
    if (!('piece' in read)) return
    // Only on their own piece it's sure whose screen is open.
    if (p.details.own && similarNames(p.details.wornBy, character) && p.recommended) void learnRecommended(game.gameId, character, p.recommended, game.element)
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
      <GearStatus screen={screen} message={message} slots={<FloatSlots game={game} slots={[{ slot, piece: chosen ?? old, look: chosen ? 'done' : undefined, mark: chosen ? 'new' : old && 'now', substats: true }]} />}>
        {unknown && <AddUnknown onClick={() => setAdding(unknown)} />}
      </GearStatus>
      {adding && (
        <CustomSets
          game={game}
          found={adding}
          onClose={(saved) => {
            setAdding(null)
            if (!saved) return
            setUnknown(null)
            setMessage(SET_SAVED)
          }}
        />
      )}
      <div className="swap" ref={compare}>
        <div>
          <h3>Now</h3>
          {old ? <PieceCard game={game} piece={old} used={usedIn(old.id)} here={build} /> : <p className="hint">Nothing in this slot yet.</p>}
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
          {saved.length > 5 && <input type="search" className="swap-search" value={text} placeholder="Search by set, character or build" aria-label="Search by set, character or build" onChange={(e) => setText(e.target.value)} />}
          <div className="piece-row">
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
          {!shown.length && <p className="hint">No artifact matches.</p>}
        </details>
      )}
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
    </>
  )
}
