import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { equipOrder, filterPlan } from '../calc/loadouts'
import { learnRecommended } from '../db/loadouts'
import type { GearPiece } from '../db/types'
import { sounds } from '../lib/sounds'
import type { GearState, SeenPiece } from './gearReader'
import { SetIcon, StatIcon } from './GearPieces'
import { GearStatus } from './GearStatus'
import { readingProblem, type GearGame, type GearMessage } from './gearText'
import type { GearScreen } from './useGearScreen'

interface Search {
  found: Record<string, 'found' | 'equipped' | 'already on' | undefined>
  /** The slot open in the game, as far as known. */
  slot: string | null
  /** Wrong pieces seen in this slot, and the most stats one had in common. */
  checked: number
  alike: number
  /** The slot where the player went past the match without putting it on. */
  passed: string | null
  /** The set of the last piece seen, when it isn't the one to look for. */
  wrongSet: string | null
}

/** Helps find a build's pieces: says for every one the player clicks whether it's the right one. */
export function EquipBuild({ game, character, pieces: list, screen, onSwap, onDone }: { game: GearGame; character: string; pieces: GearPiece[]; screen: GearScreen; onSwap: (slot: string) => void; onDone: () => void }) {
  const { cfg } = game
  const { work: listen } = screen
  // As they were at the start.
  const [{ pieces, order, plan }] = useState(() => ({ pieces: Object.fromEntries(list.map((p) => [p.slot, p])), order: equipOrder(cfg, list), plan: filterPlan(cfg, list) }))
  const label = (slot: string | null) => cfg.slots.find((s) => s.id === slot)?.label ?? 'slot'
  const [work, setWork] = useState<Search>({ found: {}, slot: null, checked: 0, alike: 0, passed: null, wrongSet: null })
  const [message, setMessage] = useState<GearMessage>({ title: `Go to the ${label(order[0])}`, text: 'Click the first artifact in the list, and the next one at every beep.' })
  const lastBack = useRef(-Infinity)
  /** The main stat, in slots where it can differ. Only information: the page doesn't advise filtering for it. */
  const mainOf = (slot: string) => ((cfg.slots.find((s) => s.id === slot)?.mains.length ?? 0) > 1 ? cfg.mains.find((m) => m.id === pieces[slot].main) : undefined)
  const isOff = (slot: string) => plan.off.some((o) => o.slot === slot)

  function whatNext(w: Search, equipFirst: boolean): string {
    const slot = order.find((s) => !w.found[s])
    if (!slot) return equipFirst ? 'Equip it. That was the last one!' : 'That was the last one!'
    const how = isOff(slot) ? ` for a ${pieces[slot].set} piece, with the filter off or changed` : plan.sets.length > 1 ? ` for a ${pieces[slot].set} piece` : ''
    return `${equipFirst ? 'Equip it, then go' : 'Go'} to the ${label(slot)}${how}.`
  }

  function goBack(slot: string) {
    setWork({ ...work, slot, found: { ...work.found, [slot]: undefined }, checked: 0, alike: 0, passed: slot, wrongSet: null })
    // The piece after a match that went by quickly is read at almost the same time.
    if (performance.now() - lastBack.current > 400) sounds.back()
    lastBack.current = performance.now()
    setMessage({ title: '← Go back!', text: `You went past the right ${label(slot)} without equipping it.`, look: 'warn' })
  }

  const onState = useEffectEvent((s: GearState) => {
    if (s.kind !== 'answered') return
    const p = s.piece
    const problem = readingProblem(s)
    if (problem) {
      sounds.problem()
      setMessage(problem)
      return
    }
    if (p.answer === 'match') {
      const slot = p.found!
      if (s.late) return goBack(slot)
      const now: Search = { slot, found: { ...work.found, [slot]: 'found' }, checked: 0, alike: 0, passed: null, wrongSet: null }
      setWork(now)
      sounds.found()
      setMessage({ title: '✓ This one!', text: whatNext(now, true), look: 'match' })
      return
    }
    const slot = p.slot ?? work.slot
    // Another piece in the same slot, and the right one was never seen being put on.
    if (slot && (work.found[slot] === 'found' || work.passed === slot)) return goBack(slot)
    if (slot && work.found[slot]) return
    if (slot && !pieces[slot]) {
      sounds.problem()
      setMessage({ title: 'Not in this build', text: `The build has nothing for the ${label(slot)}. ${whatNext(work, false)}`, look: 'warn' })
      return
    }
    const same = slot === work.slot
    setWork({ ...work, slot, passed: null, wrongSet: same ? work.wrongSet : null, checked: same ? work.checked + 1 : 1, alike: Math.max(same ? work.alike : 0, p.alike ?? 0) })
    sounds.next()
    setMessage({ title: 'Next', text: `Not this one. Looking for the ${label(slot)}.`, look: 'miss' })
  })

  const onDetails = useEffectEvent((p: SeenPiece) => {
    if (p.is) {
      const { slot, set } = p.is
      // Not in a slot that's done, or where they only have to go back.
      if (work.slot === slot && !work.found[slot] && work.passed !== slot && pieces[slot]) setWork({ ...work, wrongSet: set === pieces[slot].set ? null : set })
      return
    }
    if (!p.found || work.found[p.found] !== 'found' || !p.own) return
    if (p.recommended) void learnRecommended(game.gameId, character, p.recommended)
    const now: Search = { ...work, found: { ...work.found, [p.found]: p.putOn ? 'equipped' : 'already on' } }
    setWork(now)
    setMessage({ title: p.putOn ? '✓ Equipped' : '✓ Already on', text: whatNext(now, false), look: 'match' })
  })
  useEffect(
    () =>
      listen(
        { kind: 'find', wanted: Object.values(pieces).map((p) => ({ slot: p.slot, set: p.set, substats: p.substats })) },
        { onState: (s) => onState(s), onDetails: (p) => onDetails(p) },
      ),
    [listen, pieces],
  )

  const done = order.every((s) => work.found[s])
  const now = work.slot && pieces[work.slot] && !work.found[work.slot] ? work.slot : order.find((s) => !work.found[s])
  const slotNames = (slots: string[]) => slots.map((s) => label(s).split(' ')[0]).join(', ')
  return (
    <>
      <div className="filter-plan">
        {plan.sets.length > 0 && (
          <>
            <h3>{plan.sets.length > 1 ? 'Start by filtering for both of these sets' : 'Start by filtering for this set'}</h3>
            <div className="filter-sets">
              {plan.sets.map(({ set, slots }) => (
                <div key={set}>
                  <SetIcon game={game} set={set} />
                  <span>
                    <b>{set}</b>
                    <small>{plan.sets.length > 1 ? slotNames(slots) : `${slots.length} pieces`}</small>
                  </span>
                </div>
              ))}
            </div>
          </>
        )}
        {plan.off.length > 0 && (
          <div className="filter-off">
            {plan.off.map(({ set, slot }) => (
              <div key={slot}>
                <SetIcon game={game} set={set} slot={slot} />
                <span>
                  {label(slot)}: <b className="unit">{set}</b>
                </span>
              </div>
            ))}
            <small>
              {plan.sets.length ? 'These come last. Turn' : 'Turn'} the filter off and only click artifacts that look like {plan.off.length > 1 ? 'these' : 'this one'}, or filter for the set.
            </small>
          </div>
        )}
      </div>
      <GearStatus screen={screen} message={message}>
        {work.wrongSet && work.slot && message.look === 'miss' && (
          <p className="gear-wrong">
            Wrong set: this is {work.wrongSet}. You need <b className="unit">{pieces[work.slot].set}</b>.{!isOff(work.slot) && ' Check the set filter.'}
          </p>
        )}
        {work.checked > 0 && !work.wrongSet && message.look === 'miss' && (
          <p className="hint">
            {work.checked} checked{work.alike >= cfg.substatCount - 1 ? `, and one had ${work.alike} of ${cfg.substatCount} substats right` : ''}. At the end of the list? Then it was rerolled or is gone:{' '}
            <button type="button" className="link" onClick={() => onSwap(work.slot ?? order[0])}>
              swap it for another one
            </button>
          </p>
        )}
      </GearStatus>
      <ul className="equip-steps">
        {order.map((slot) => {
          const main = mainOf(slot)
          return (
            <li key={slot} className={work.found[slot] ? 'done' : slot === now ? 'now' : undefined} aria-current={slot === now && !work.found[slot] ? 'step' : undefined}>
              <SetIcon game={game} set={pieces[slot].set} slot={slot} />
              <span>
                <b>{label(slot)}</b>
                {main && (
                  <span className="main">
                    <StatIcon game={game} id={main.id} label="" /> {main.label}
                  </span>
                )}
                <small className={isOff(slot) ? 'off' : undefined}>{pieces[slot].set}</small>
                {work.found[slot] && <small className="mark">✓ {work.found[slot]}</small>}
              </span>
            </li>
          )
        })}
      </ul>
      <button type="button" className={done ? 'primary' : undefined} onClick={onDone}>
        {done ? 'Done' : 'Cancel'}
      </button>
    </>
  )
}
