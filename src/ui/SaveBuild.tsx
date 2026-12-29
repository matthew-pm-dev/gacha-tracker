import { useEffect, useEffectEvent, useRef, useState } from 'react'
import type { UnknownPiece } from '../calc/customsets'
import { characterFor, type PieceFacts } from '../calc/loadouts'
import { addSeen, type Saving } from '../calc/savebuild'
import { learnRecommended } from '../db/loadouts'
import { useGlobalSetting } from '../db/settings'
import { sounds } from '../lib/sounds'
import type { GearState, SeenPiece } from './gearReader'
import { AddUnknown, CustomSets } from './CustomSets'
import { pieceRead, readingProblem, SET_SAVED, unknownMessage, unknownPiece, type GearGame, type GearMessage } from './gearText'
import { EmptySlot, FloatSlots, PieceBox } from './GearPieces'
import { GearStatus } from './GearStatus'
import type { GearScreen } from './useGearScreen'

/** Reads what a character is wearing, slot by slot, and saves it as a build. */
export function SaveBuild({ game, character, names, screen, onSave, onCancel }: { game: GearGame; character: string; names: string[]; screen: GearScreen; onSave: (name: string, pieces: PieceFacts[]) => Promise<void>; onCancel: () => void }) {
  const { cfg } = game
  const { work } = screen
  const [saving, setSaving] = useState<Saving>({ slots: {}, name: cfg.ownNames.includes(character) ? undefined : character, open: null, onScreen: false })
  const [name, setName] = useState(names.length ? `Build ${names.length + 1}` : 'Main')
  const [message, setMessage] = useState<GearMessage>({
    title: 'Open any slot',
    text: `In the game, open ${character}'s artifacts and click any of them. Go to another slot at every beep.`,
  })
  const nameBox = useRef<HTMLInputElement>(null)
  const label = (slot: string) => cfg.slots.find((s) => s.id === slot)?.label ?? slot
  const picked = (s: Saving) => cfg.slots.filter((slot) => s.slots[slot.id]).length
  const count = picked(saving)
  const complete = count === cfg.slots.length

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
    if ('problem' in read) {
      sounds.problem()
      return setMessage(read.problem)
    }
    const { wornBy, own } = p.details
    const { piece } = read
    // The list's spelling, if it's someone in it.
    const now = addSeen(saving, { piece, wornBy: wornBy && (characterFor(game.characters, wornBy)?.name ?? wornBy), own: !!own })
    setSaving(now)
    if (now.onScreen && p.recommended) void learnRecommended(game.gameId, character, p.recommended, game.element)
    const wearer = now.slots[piece.slot]!.wearer
    const note = wearer ? `${wearer} is wearing this one. ` : ''
    const left = cfg.slots.filter((s) => !now.slots[s.id])
    if (left.length || complete) sounds.next()
    else sounds.found()
    setMessage({ title: `✓ ${label(piece.slot)}`, text: `${note}${left.length ? `Click another one to change it, or go on to ${left.length > 1 ? 'another slot' : `the ${left[0].label}`}.` : 'All slots are filled. Click another one to change it, or save the build.'}`, look: 'match', short: `${note}${left.length ? '' : 'All slots are filled. Save it on the page.'}` })
  })
  useEffect(() => work({ kind: 'keep' }, { onState: (s) => onState(s), onDetails: (p) => onDetails(p) }), [work])
  useEffect(() => {
    if (complete) nameBox.current?.select()
  }, [complete])

  return (
    <>
      <GearStatus
        screen={screen}
        message={message}
        slots={<FloatSlots game={game} slots={cfg.slots.map(({ id }) => ({ slot: id, piece: saving.slots[id]?.piece, look: id === saving.open ? 'open' : saving.slots[id] ? 'done' : undefined, mark: saving.slots[id] && 'added', substats: true }))} />}
      >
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
      <div className="build">
        <div className="piece-row">
          {cfg.slots.map(({ id: slot, label }) => {
            const pick = saving.slots[slot]
            const open = slot === saving.open
            return (
              <div key={slot} className={open ? 'piece-slot open' : 'piece-slot'}>
                <small className="slot-state">{open ? 'Open in the game' : pick ? '✓ Added' : ''}</small>
                {pick ? (
                  <PieceBox game={game} piece={pick.piece} />
                ) : (
                  <EmptySlot game={game} slot={slot}>
                    {label}
                  </EmptySlot>
                )}
                <small className="slot-note">{pick?.wearer ? `Worn by ${pick.wearer}` : pick?.wearer === '' ? 'Not worn' : ''}</small>
              </div>
            )
          })}
        </div>
        <p className="hint">Nothing is final until you save: click another artifact in any slot, and it replaces the one here. {character} doesn't have to wear them.</p>
      </div>
      <form
        className="loadout-form"
        onSubmit={(e) => {
          e.preventDefault()
          if (count && name.trim()) void onSave(name.trim(), cfg.slots.flatMap((s) => saving.slots[s.id]?.piece ?? []))
        }}
      >
        <label>
          Build name
          <input ref={nameBox} value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <button className="primary" disabled={!count || !name.trim()}>
          {count && !complete ? `Save with ${count} of ${cfg.slots.length}` : 'Save build'}
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </form>
    </>
  )
}
