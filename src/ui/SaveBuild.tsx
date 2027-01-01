import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { characterFor, pieceKey, type PieceFacts } from '../calc/loadouts'
import { suggestBuildName } from '../calc/setnames'
import { accept, addSeen, askAbout, type Saving } from '../calc/savebuild'
import { learnRecommended } from '../db/loadouts'
import { sounds } from '../lib/sounds'
import type { GearState, SeenPiece } from './gearReader'
import { AddSetDialog, AddSetOverlay, AddUnknown } from './AddSet'
import { pieceRead, readingProblem, slotColumns, type GearGame, type GearMessage } from './gearText'
import { EmptySlot, FloatSlots, PieceBox, PieceCard } from './GearPieces'
import { GearStatus } from './GearStatus'
import type { GearScreen } from './useGearScreen'
import { useUnknownPiece } from './useUnknownPiece'

/** Reads what a character is wearing, slot by slot, and saves it as a build. `edit`: changes that one instead, and asks before replacing anything. */
export function SaveBuild({ game, character, names, edit, screen, onSave, onCancel }: {
  game: GearGame
  character: string
  names: string[]
  edit?: { name: string; pieces: PieceFacts[] }
  screen: GearScreen
  onSave: (name: string, pieces: PieceFacts[]) => Promise<void>
  onCancel: () => void
}) {
  const { cfg } = game
  const { work } = screen
  const [saving, setSaving] = useState<Saving>({ slots: Object.fromEntries((edit?.pieces ?? []).map((piece) => [piece.slot, { piece }])), name: cfg.ownNames.includes(character) ? undefined : character, open: null, onScreen: false })
  /** What the player called it. Until they type something, the name follows the artifacts. */
  const [typed, setTyped] = useState(edit?.name)
  const suggested = typed === undefined ? suggestBuildName(game.sets, cfg.slots.flatMap((s) => saving.slots[s.id]?.piece ?? []), names) : ''
  const name = typed ?? suggested
  const [message, setMessage] = useState<GearMessage>(
    edit
      ? { title: `Click a new ${cfg.words.piece}`, text: 'In the game, click the one to use in this build, in any slot. Nothing is replaced until you confirm it.' }
      : { title: 'Open any slot', text: `In the game, open ${character}'s ${cfg.words.pieces} and click any of them. Go to another slot at every beep.` },
  )
  const nameBox = useRef<HTMLInputElement>(null)
  const label = (slot: string) => cfg.slots.find((s) => s.id === slot)?.label ?? slot
  const picked = (s: Saving) => cfg.slots.filter((slot) => s.slots[slot.id]).length
  const count = picked(saving)
  const complete = count === cfg.slots.length
  const before = (slot: string) => edit?.pieces.find((p) => p.slot === slot)
  const isChanged = (slot: string) => {
    const [old, now] = [before(slot), saving.slots[slot]?.piece]
    return !!edit && !!now && (!old || pieceKey(old) !== pieceKey(now))
  }
  const changed = edit && (cfg.slots.some((s) => isChanged(s.id)) || name.trim() !== edit.name)
  const { asked } = saving
  const old = asked && saving.slots[asked.slot]?.piece
  const answer = (use: boolean) => {
    if (!asked) return
    setSaving(use ? accept(saving) : { ...saving, asked: undefined })
    setMessage(use ? { title: `✓ ${label(asked.slot)}`, text: 'Click another one to change, or save the build.', look: 'match', short: 'Save the build on the page.' } : { title: 'Nothing changed', text: 'Click another one, in any slot.' })
  }
  const useIt = asked && (
    <button type="button" className="primary" onClick={() => answer(true)}>
      {old ? 'Replace' : 'Add'}
    </button>
  )

  const unknown = useUnknownPiece(game, screen.floating, setMessage)
  const onState = useEffectEvent((s: GearState) => {
    if (s.kind === 'answered') unknown.clear()
    const problem = readingProblem(cfg, s)
    if (!problem) return
    setSaving({ ...saving, asked: undefined })
    sounds.problem()
    setMessage(problem)
  })
  const onDetails = useEffectEvent((p: SeenPiece) => {
    if (!p.details?.final) return
    if (unknown.take(p)) return setSaving({ ...saving, asked: undefined })
    const read = pieceRead(p)
    if ('problem' in read) {
      setSaving({ ...saving, asked: undefined })
      sounds.problem()
      return setMessage(read.problem)
    }
    const { wornBy, own } = p.details
    const { piece } = read
    // The list's spelling, if it's someone in it.
    const now = (edit ? askAbout : addSeen)(saving, { piece, wornBy: wornBy && (characterFor(game.characters, wornBy)?.name ?? wornBy), own: !!own })
    setSaving(now)
    if (now.onScreen && p.recommended) void learnRecommended(game.gameId, character, p.recommended, game.element)
    const wearer = (now.asked?.pick ?? now.slots[piece.slot]!).wearer
    const note = wearer ? `${wearer} is wearing this one. ` : ''
    if (edit) {
      sounds.next()
      const has = now.slots[piece.slot]
      return setMessage(
        now.asked
          ? { title: `${has ? 'Replace' : 'Add'} ${label(piece.slot)}?`, text: `${note}${has ? 'This would take the place of the one in the build.' : 'This slot is empty.'} To leave it as it is, just click another one.`, look: 'miss', short: note }
          : { title: 'Already in the build', text: `This is the build's ${label(piece.slot)}. Click the one you want instead.`, short: `It's the build's ${label(piece.slot)}.` },
      )
    }
    const left = cfg.slots.filter((s) => !now.slots[s.id])
    if (left.length || complete) sounds.next()
    else sounds.found()
    setMessage({ title: `✓ ${label(piece.slot)}`, text: `${note}${left.length ? `Click another one to change it, or go on to ${left.length > 1 ? 'another slot' : `the ${left[0].label}`}.` : 'All slots are filled. Click another one to change it, or save the build.'}`, look: 'match', short: `${note}${left.length ? '' : 'All slots are filled. Save it on the page.'}` })
  })
  useEffect(() => work({ kind: 'keep' }, { onState: (s) => onState(s), onDetails: (p) => onDetails(p) }), [work])
  useEffect(() => {
    if (complete && suggested) nameBox.current?.select()
  }, [complete, suggested])

  return (
    <>
      <GearStatus
        words={cfg.words}
        screen={screen}
        beta={game.beta}
        message={message}
        slots={<FloatSlots game={game} slots={cfg.slots.map(({ id }) => ({ slot: id, piece: (id === asked?.slot ? asked.pick : saving.slots[id])?.piece, look: id === saving.open ? 'open' : (edit ? isChanged(id) : saving.slots[id]) ? 'done' : undefined, mark: id === asked?.slot ? undefined : edit ? (isChanged(id) ? 'changed' : undefined) : saving.slots[id] && 'added', substats: true }))} />}
        floatButton={
          <>
            {useIt}
            <AddUnknown pieces={unknown} place="overlay" />
          </>
        }
        floatForm={unknown.adding?.place === 'overlay' && <AddSetOverlay game={game} pieces={unknown} />}
      >
        <AddUnknown pieces={unknown} place="page" />
        {asked && (
          <div className="recruit-actions">
            {useIt}
            <button type="button" onClick={() => answer(false)}>
              {old ? 'Keep the old one' : 'Leave it empty'}
            </button>
          </div>
        )}
      </GearStatus>
      <AddSetDialog game={game} pieces={unknown} />
      {asked && (
        <div className="swap">
          <div>
            <h3>Now</h3>
            {old ? <PieceCard game={game} piece={old} /> : <p className="hint">Nothing in this slot yet.</p>}
          </div>
          <div>
            <h3>New</h3>
            <PieceCard game={game} piece={asked.pick.piece} />
          </div>
        </div>
      )}
      <div className="build">
        <div className="piece-row" style={slotColumns(cfg)}>
          {cfg.slots.map(({ id: slot, label }) => {
            const pick = saving.slots[slot]
            const open = slot === saving.open
            return (
              <div key={slot} className={open ? 'piece-slot open' : 'piece-slot'}>
                <small className="slot-state">{open ? 'Open in the game' : isChanged(slot) ? '✓ Changed' : pick && !edit ? '✓ Added' : ''}</small>
                {pick ? (
                  <PieceBox game={game} piece={pick.piece} />
                ) : (
                  <EmptySlot game={game} slot={slot}>
                    {label}
                  </EmptySlot>
                )}
                <small className="slot-note">{pick?.wearer ? `Worn by ${pick.wearer}` : pick?.wearer === '' ? 'Not worn' : ''}</small>
                {isChanged(slot) && (
                  <button type="button" className="link put-back" onClick={() => setSaving({ ...saving, slots: { ...saving.slots, [slot]: before(slot) && { piece: before(slot)! } } })}>
                    {before(slot) ? 'Put the old one back' : 'Take it out'}
                  </button>
                )}
              </div>
            )
          })}
        </div>
        <p className="hint">{edit ? 'Nothing is final until you save.' : `Nothing is final until you save: click another ${cfg.words.piece} in any slot, and it replaces the one here.`} {character} doesn't have to wear them.</p>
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
          <input ref={nameBox} value={name} onChange={(e) => setTyped(e.target.value)} />
        </label>
        <button className="primary" disabled={!count || !name.trim() || (edit && !changed)}>
          {edit ? 'Save changes' : count && !complete ? `Save with ${count} of ${cfg.slots.length}` : 'Save build'}
        </button>
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      </form>
    </>
  )
}
