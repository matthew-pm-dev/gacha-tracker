import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { foundPiece, leftPiece, NEW_SEARCH, openSlot, wornPiece, type Search } from '../calc/equipping'
import { equipOrder, filterPlan } from '../calc/loadouts'
import { learnRecommended, rememberWorn } from '../db/loadouts'
import { setGameSetting } from '../db/settings'
import type { GearPiece } from '../db/types'
import { sounds } from '../lib/sounds'
import type { GearState, SeenPiece } from './gearReader'
import { Wearers } from './CharacterTiles'
import { FloatSlots, SetIcon, StatIcon } from './GearPieces'
import { GearStatus } from './GearStatus'
import { offColor, readingProblem, slotColumns, type GearGame, type GearMessage, type RosterCharacter, theSlot } from './gearText'
import { useFit } from './useFit'
import type { GearScreen } from './useGearScreen'

/** Helps find a build's pieces: says for every one the player clicks whether it's the right one. `taken`: who some of them were just put on, by piece. `mates`: who else in the team needs them. */
export function EquipBuild({ game, character, pieces: list, find, taken: given, mates, screen, onSwap, onDone }: { game: GearGame; character: string; pieces: GearPiece[]; find: (name: string) => RosterCharacter; taken: Map<string, string>; mates: Map<string, string[]>; screen: GearScreen; onSwap: (slot: string) => void; onDone: () => void }) {
  const { cfg } = game
  const { work: listen } = screen
  /** The sets the game lists first for them without a filter. */
  const first = find(character).recommended
  // As they were at the start.
  const [{ pieces, order, plan }] = useState(() => ({ pieces: Object.fromEntries(list.map((p) => [p.slot, p])), order: equipOrder(cfg, list), plan: filterPlan(cfg, list, first) }))
  const label = (slot: string | null) => cfg.slots.find((s) => s.id === slot)?.label ?? 'slot'
  const [work, setWork] = useState<Search>(NEW_SEARCH)
  // Only told, never asked: the player may well want to take it.
  const [taken, setTaken] = useState(given)
  const inShort = (slots: string[]) => (cfg.numbered ? `${slots.length > 1 ? cfg.words.pieces : cfg.words.piece} ` : '') + slots.map((id) => cfg.slots.find((s) => s.id === id)?.short ?? 'slot').join(', ')
  const byName = (of: (id: string) => string[]) => {
    const names = new Map<string, string[]>()
    for (const slot of order) for (const name of of(pieces[slot].id)) names.set(name, [...(names.get(name) ?? []), slot])
    return [...names]
  }
  const takenFrom = byName((id) => (taken.has(id) ? [taken.get(id)!] : []))
  const sharedWith = byName((id) => (mates.get(id) ?? []).filter((name) => taken.get(id) !== name))
  const wearers = (slot: string) => [...new Set([...(taken.has(pieces[slot].id) ? [taken.get(pieces[slot].id)!] : []), ...(mates.get(pieces[slot].id) ?? [])])].map(find)
  const [message, setMessage] = useState<GearMessage>({ title: 'Open any slot', text: `Start anywhere, the order doesn't matter. Click through a slot's ${cfg.words.pieces}, one more at every beep.`, short: takenFrom.map(([name, slots]) => `Just put on ${name}: ${inShort(slots)}`).join('. ') })
  const lastBack = useRef(-Infinity)
  /** The main stat, in slots where it can differ. Only information: the page doesn't advise filtering for it. */
  const mainOf = (slot: string) => ((cfg.slots.find((s) => s.id === slot)?.mains.length ?? 0) > 1 ? cfg.mains.find((m) => m.id === pieces[slot].main) : undefined)
  const filtered = plan.sets.length > 0 && !plan.listedFirst
  const isOff = (slot: string) => plan.off.some((o) => o.slot === slot)

  /** The slots that aren't done. Which one comes next is up to the player. */
  const leftIn = (w: Search) => order.filter((s) => !w.found[s])

  function whatNext(w: Search, equipFirst: boolean): string {
    const left = leftIn(w)
    if (!left.length) return equipFirst ? 'Equip it. That was the last one!' : 'That was the last one!'
    const [slot] = left
    const filter = left.every(isOff) && filtered ? ', with the filter off or changed' : ''
    const where = left.length > 1 ? `another slot${filter}` : `${theSlot(cfg, slot)}${isOff(slot) || plan.sets.length > 1 ? ` for a ${pieces[slot].set} piece` : ''}${filter}`
    return `${equipFirst ? 'Equip it, then go' : 'Go'} to ${where}.`
  }

  /** What the overlay adds to a match: only what the slots don't show. */
  function short(w: Search): string {
    const left = leftIn(w)
    return !left.length ? 'That was the last one!' : left.every(isOff) && filtered ? 'Then turn the filter off for the rest.' : ''
  }

  function goBack(w: Search, slot: string) {
    setWork({ ...w, slot, found: { ...w.found, [slot]: undefined }, checked: 0, alike: 0, passed: slot, wrongSet: null })
    // The piece after a match that went by quickly is read at almost the same time.
    if (performance.now() - lastBack.current > 400) sounds.back()
    lastBack.current = performance.now()
    setMessage({ title: '← Go back!', text: `You went past the right ${cfg.numbered ? cfg.words.piece : label(slot)} without equipping it.`, look: 'warn', short: '' })
  }

  const onState = useEffectEvent((s: GearState) => {
    if (s.kind !== 'answered') return
    const p = s.piece
    const problem = readingProblem(cfg, s)
    if (problem) {
      sounds.problem()
      setMessage(problem)
      return
    }
    if (p.answer === 'match') {
      const slot = p.found!
      const w = openSlot(work, slot)
      if (s.late) return goBack(w, slot)
      const now = foundPiece(w, slot)
      setWork(now)
      sounds.found()
      setMessage({ title: '✓ This one!', text: whatNext(now, true), look: 'match', short: short(now) })
      return
    }
    const slot = p.slot ?? work.slot
    const w = openSlot(work, slot)
    if (w !== work) setWork(w)
    // Another piece in the same slot, and the right one was never seen being put on.
    if (slot && (w.found[slot] === 'found' || w.passed === slot)) return goBack(w, slot)
    if (slot && w.found[slot]) return
    if (slot && !pieces[slot]) {
      sounds.problem()
      setMessage({ title: 'Not in this build', text: `The build has nothing for ${theSlot(cfg, slot)}. ${whatNext(w, false)}`, look: 'warn', short: `It has nothing for ${theSlot(cfg, slot)}.` })
      return
    }
    const same = slot === w.slot
    setWork({ ...w, slot, passed: null, wrongSet: same ? w.wrongSet : null, checked: same ? w.checked + 1 : 1, alike: Math.max(same ? w.alike : 0, p.alike ?? 0) })
    sounds.next()
    setMessage({ title: 'Next', text: `Not this one. Looking for ${theSlot(cfg, slot)}.`, look: 'miss' })
  })

  const onDetails = useEffectEvent((p: SeenPiece) => {
    if (p.is) {
      const { slot, set } = p.is
      // Not in a slot that's done, or where they only have to go back.
      if (work.slot === slot && !work.found[slot] && work.passed !== slot && pieces[slot]) setWork({ ...work, wrongSet: set === pieces[slot].set ? null : set })
      return
    }
    const slot = p.found
    if (!slot) return
    if (!p.own) return setWork(leftPiece(work, slot))
    if (p.recommended) void learnRecommended(game.gameId, character, p.recommended, game.element)
    if (work.found[slot] && work.found[slot] !== 'found') return
    void rememberWorn(game.gameId, pieces[slot], character, game.beta)
    const now = wornPiece(work, slot, !!p.putOn)
    setWork(now)
    // They may be in another slot by now, with its own message.
    if (work.open === slot) setMessage({ title: p.putOn ? '✓ Equipped' : '✓ Already on', text: whatNext(now, false), look: 'match', short: short(now) })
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
  // Only the slot that's open: any other one can come next.
  const now = work.slot && pieces[work.slot] && !work.found[work.slot] ? work.slot : null
  const slotNames = inShort
  const page = useFit<HTMLDivElement>(4)
  return (
    <div className="equip-page" ref={page}>
      {(takenFrom.length > 0 || sharedWith.length > 0) && (
        <div className="taken-note">
          <ul>
            {takenFrom.map(([name, slots]) => (
              <li key={name}>
                <Wearers game={game} who={[find(name)]} />
                <span>
                  You just put {slots.length > 1 ? 'these' : 'this'} on <b>{name}</b>: {slotNames(slots)}
                </span>
              </li>
            ))}
            {sharedWith.map(([name, slots]) => (
              <li key={`shared ${name}`}>
                <Wearers game={game} who={[find(name)]} />
                <span>
                  <b>{name}</b> uses {slots.length > 1 ? 'these' : 'this'} in the team too: {slotNames(slots)}
                </span>
              </li>
            ))}
          </ul>
          {takenFrom.length > 0 && (
            <button
              type="button"
              className="link"
              title="Hides these reminders until you equip something again. Your builds stay as they are."
              onClick={() => {
                void setGameSetting(game.gameId, 'justEquipped', [])
                setTaken(new Map())
                if (message.title === 'Open any slot') setMessage({ ...message, short: '' })
              }}
            >
              Ignore recently equipped
            </button>
          )}
        </div>
      )}
      <div className="filter-plan">
        {plan.sets.length > 0 && (
          <>
            <h3>{plan.listedFirst ? 'Look' : 'Filter'} for {plan.sets.length > 1 ? 'these sets' : 'this set'}</h3>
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
              <div key={slot} style={offColor(game, set)}>
                <SetIcon game={game} set={set} slot={slot} />
                <span>
                  {label(slot)}: <b className="unit">{set}</b>
                </span>
              </div>
            ))}
            <small>
              {plan.listedFirst ? `Filter for ${plan.off.length > 1 ? 'their sets' : 'its set'}.` : plan.sets.length > 0 ? `Change the filter for ${plan.off.length > 1 ? 'these' : 'this'}, or turn it off.` : 'Filter for the set of each.'}
            </small>
          </div>
        )}
      </div>
      <GearStatus
        words={cfg.words}
        screen={screen}
        beta={game.beta}
        message={message}
        slots={<FloatSlots game={game} slots={cfg.slots.filter((s) => pieces[s.id]).map(({ id }) => ({ slot: id, piece: pieces[id], main: mainOf(id)?.id, off: isOff(id), wearers: wearers(id), look: work.found[id] ? 'done' : id === now ? 'open' : work.missed.includes(id) ? 'missed' : undefined, mark: work.found[id] ?? (work.missed.includes(id) ? 'not equipped' : undefined) }))} />}
        note={
          work.wrongSet && now && message.look === 'miss' ? (
            <span className="wrong">
              Wrong set. You need <b>{pieces[now].set}</b>.
            </span>
          ) : work.missed.length > 0 && message.look !== 'warn' ? (
            <span className="wrong">Not equipped: {slotNames(work.missed)}</span>
          ) : undefined
        }
      >
        {work.wrongSet && work.slot && message.look === 'miss' && (
          <p className="gear-wrong">
            Wrong set: this is {work.wrongSet}. You need <b className="unit">{pieces[work.slot].set}</b>.{!isOff(work.slot) && !plan.listedFirst && ' Check the set filter.'}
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
      <ul className="equip-steps" style={slotColumns(cfg)}>
        {order.map((slot) => {
          const main = mainOf(slot)
          return (
            <li key={slot} data-off={isOff(slot) || undefined} style={isOff(slot) ? offColor(game, pieces[slot].set) : undefined} className={work.found[slot] ? 'done' : slot === now ? 'now' : work.missed.includes(slot) ? 'missed' : undefined} aria-current={slot === now && !work.found[slot] ? 'step' : undefined}>
              <span className="tagged-piece">
                <SetIcon game={game} set={pieces[slot].set} slot={slot} />
                {wearers(slot).length > 0 && <Wearers game={game} who={wearers(slot)} />}
              </span>
              <span>
                <b>{label(slot)}</b>
                {main && (
                  <span className="main">
                    <StatIcon game={game} id={main.id} label="" /> {main.label}
                  </span>
                )}
                <small className={isOff(slot) ? 'off' : undefined}>{pieces[slot].set}</small>
                {/* There from the start, so the row doesn't get taller at the first one. */}
                <small className={work.missed.includes(slot) ? 'state off' : 'state mark'}>{work.missed.includes(slot) ? 'Not equipped' : work.found[slot] && `✓ ${work.found[slot]}`}</small>
              </span>
            </li>
          )
        })}
      </ul>
      <button type="button" className={done ? 'primary' : undefined} onClick={onDone}>
        {done ? 'Done' : 'Cancel'}
      </button>
    </div>
  )
}
