import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useEffectEvent, useMemo, useRef, useState, type FormEvent } from 'react'
import { similarNames } from '../calc/gear'
import { equipOrder, likelyName, setCounts, type PieceFacts, type SharedChange } from '../calc/loadouts'
import { db } from '../db/db'
import { applyShared, deleteLoadout, restoreLoadout, saveLoadout } from '../db/loadouts'
import type { GearPiece, Loadout } from '../db/types'
import type { GearConfig } from '../games/gear/types'
import type { GameId } from '../games/types'
import { canShareScreen } from '../lib/screen'
import { allowSounds, sounds } from '../lib/sounds'
import { GearReader, type GearState, type SeenPiece } from './gearReader'
import { PieceList } from './LoadoutPieces'
import { setNotice } from './notices'
import { UndoBar } from './UndoBar'

/** Saving: the worn pieces read so far. `editing`: the build they'll replace. */
interface Saving {
  kind: 'save'
  editing?: Loadout
  got: Record<string, PieceFacts>
  /** Read in this session, so not only left over from the build being edited. */
  fresh: string[]
  /** Pieces that may not be meant, by slot. Only used if the player says so. */
  asked: Record<string, { piece: PieceFacts; wearer: string; own: boolean }>
  /** The character's name, as read off the pieces they wear. */
  names: string[]
}

/** Equipping: which pieces were found. */
interface Equipping {
  kind: 'equip'
  build: Loadout
  pieces: Record<string, PieceFacts>
  order: string[]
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

type Work = { kind: 'none' } | Saving | Equipping

interface Message {
  title: string
  text: string
  look?: 'match' | 'miss' | 'warn'
  /** The slot with a piece that may not be meant. */
  ask?: string
}

const nextSlot = (w: Equipping) => (w.slot && !w.found[w.slot] ? w.slot : (w.order.find((s) => !w.found[s]) ?? null))

/** Saves which artifacts a character wears, by reading them off the screen, and finds them again later. */
export function LoadoutHelper({ gameId, cfg }: { gameId: GameId; cfg: GearConfig }) {
  const [state, setState] = useState<GearState>({ kind: 'idle' })
  const [sharing, setSharing] = useState(false)
  const [work, setWork] = useState<Work>({ kind: 'none' })
  const [message, setMessage] = useState<Message | null>(null)
  const [shared, setShared] = useState<SharedChange[]>([])
  const [deleted, setDeleted] = useState<{ loadout: Loadout; pieces: GearPiece[] } | null>(null)
  const reader = useRef<GearReader | null>(null)
  const lastBack = useRef(-Infinity)
  const builds = useLiveQuery(() => db.loadouts.where('gameId').equals(gameId).toArray(), [gameId])
  const gear = useLiveQuery(() => db.gear.where('gameId').equals(gameId).toArray(), [gameId])
  const byId = useMemo(() => new Map((gear ?? []).map((g) => [g.id, g])), [gear])
  const label = (slot: string | null) => cfg.slots.find((s) => s.id === slot)?.label ?? 'slot'

  const onState = useEffectEvent((s: GearState) => {
    setState(s)
    if (s.kind === 'idle' || s.kind === 'error') setSharing(!!reader.current?.sharing)
    if (s.kind !== 'answered') return
    const p = s.piece
    if (p.answer === 'gave up') {
      sounds.problem()
      setMessage({ title: "Can't read it", text: s.late ? 'It was gone too quickly. Go back to it.' : 'Something may be covering it. Click another piece, then this one again.', look: 'warn' })
    } else if (work.kind === 'save') {
      if (p.answer !== 'not maxed') return
      sounds.problem()
      setMessage({ title: 'Not maxed', text: `This one is +${p.level}. Only fully leveled artifacts can be saved.`, look: 'warn' })
    } else if (work.kind === 'equip') onSearched(work, p, s.late)
  })

  function onSearched(w: Equipping, p: SeenPiece, late: boolean) {
    if (p.answer === 'match') {
      const slot = p.found!
      if (late) return goBack(w, slot)
      const now: Equipping = { ...w, slot, found: { ...w.found, [slot]: 'found' }, checked: 0, alike: 0, passed: null, wrongSet: null }
      setWork(now)
      sounds.found()
      setMessage({ title: '✓ This one!', text: whatNext(now, true), look: 'match' })
      return
    }
    const slot = p.slot ?? w.slot
    // Another piece in the same slot, and the right one was never seen being put on.
    if (slot && (w.found[slot] === 'found' || w.passed === slot)) return goBack(w, slot)
    if (slot && w.found[slot]) return
    const same = slot === w.slot
    setWork({ ...w, slot, passed: null, wrongSet: same ? w.wrongSet : null, checked: same ? w.checked + 1 : 1, alike: Math.max(same ? w.alike : 0, p.alike ?? 0) })
    sounds.next()
    setMessage({ title: 'Next', text: `Not this one. Looking for the ${label(slot)}.`, look: 'miss' })
  }

  function goBack(w: Equipping, slot: string) {
    setWork({ ...w, slot, found: { ...w.found, [slot]: undefined }, checked: 0, alike: 0, passed: slot, wrongSet: null })
    // The piece after a match that went by quickly is read at almost the same time.
    if (performance.now() - lastBack.current > 400) sounds.back()
    lastBack.current = performance.now()
    setMessage({ title: '← Go back!', text: `You went past the right ${label(slot)} without equipping it.`, look: 'warn' })
  }

  function whatNext(w: Equipping, equipFirst: boolean): string {
    const slot = w.order.find((s) => !w.found[s])
    if (!slot) return equipFirst ? 'Equip it. That was the last one!' : 'That was the last one!'
    const filter = w.pieces[slot].set === w.pieces[w.slot ?? slot]?.set ? '' : `, and filter for ${w.pieces[slot].set}`
    return `${equipFirst ? 'Equip it, then go' : 'Go'} to the ${label(slot)}${filter}.`
  }

  const onDetails = useEffectEvent((p: SeenPiece) => {
    if (work.kind === 'equip' && p.is) {
      const { slot, set } = p.is
      // Not in a slot that's done, or where they only have to go back.
      if (work.slot === slot && !work.found[slot] && work.passed !== slot && work.pieces[slot]) setWork({ ...work, wrongSet: set === work.pieces[slot].set ? null : set })
    } else if (work.kind === 'equip') {
      if (!p.found || work.found[p.found] !== 'found' || !p.own) return
      const now: Equipping = { ...work, found: { ...work.found, [p.found]: p.putOn ? 'equipped' : 'already on' } }
      setWork(now)
      setMessage({ title: p.putOn ? '✓ Equipped' : '✓ Already on', text: whatNext(now, false), look: 'match' })
    } else if (work.kind === 'save' && p.details?.final) onRead(work, p)
  })

  function onRead(w: Saving, p: SeenPiece) {
    const d = p.details!
    if (!d.piece || !d.main || !d.checked || d.own === null) {
      sounds.problem()
      const what = [!d.piece && 'its name', !d.main && 'its main stat', !d.checked && 'its substats', d.own === null && 'who wears it'].filter(Boolean).join(' and ')
      return setMessage({ title: 'Not certain', text: `Couldn't be sure of ${what}. Go to another slot and back to try again.`, look: 'warn' })
    }
    const { set, slot } = d.piece
    const piece: PieceFacts = { slot, set, main: d.main, stars: p.stars, substats: p.lines.filter((l) => l !== null) }
    const sameCharacter = !d.wornBy || !w.names.length || w.names.some((name) => similarNames(name, d.wornBy))
    if (d.own && sameCharacter) return keep(w, piece, d.wornBy)
    setWork({ ...w, asked: { ...w.asked, [slot]: { piece, wearer: d.wornBy, own: d.own } } })
    sounds.ask()
    setMessage(
      d.own
        ? { title: 'Another character?', text: `This is ${d.wornBy}'s, but the build is for ${likelyName(w.names)}.`, look: 'warn', ask: slot }
        : {
            title: d.wornBy ? `Worn by ${d.wornBy}` : 'Nobody wears it',
            text: `The character on screen isn't wearing this one, and may have nothing in this slot. Use it for the build anyway, or go on to the next slot.`,
            look: 'warn',
            ask: slot,
          },
    )
  }

  /** Takes a piece into the build. `name`: the character's, when it was read off this piece. */
  function keep(w: Saving, piece: PieceFacts, name: string) {
    const { [piece.slot]: _, ...asked } = w.asked
    const now: Saving = { ...w, got: { ...w.got, [piece.slot]: piece }, fresh: [...new Set([...w.fresh, piece.slot])], asked, names: name ? [...w.names, name] : w.names }
    setWork(now)
    const left = cfg.slots.find((s) => !now.fresh.includes(s.id) && !asked[s.id])
    const open = Object.keys(asked).length
    if (left) {
      sounds.next()
      setMessage({ title: `✓ ${label(piece.slot)}`, text: `Next: ${left.label}.`, look: 'match' })
    } else {
      sounds.found()
      setMessage({ title: '✓ All read', text: `${open ? `${open === 1 ? 'One slot is' : `${open} slots are`} left out unless you use the artifact shown there. ` : ''}Give the build a name and save it.`, look: 'match' })
    }
  }

  function acceptAsked(slot: string) {
    if (work.kind !== 'save' || !work.asked[slot]) return
    const { piece, wearer, own } = work.asked[slot]
    keep(work, piece, own ? wearer : '')
  }

  useEffect(() => {
    const r = new GearReader(cfg, onState, onDetails)
    reader.current = r
    return () => {
      if (r.close()) setNotice('Screen sharing stopped, because you left the Utilities tab.')
    }
  }, [cfg])

  const share = async () => {
    allowSounds()
    setSharing((await reader.current?.start()) ?? false)
  }
  /** Starts something, and the sharing too if it isn't on yet. */
  const begin = (w: Saving | Equipping, first: Message) => {
    setWork(w)
    setMessage(first)
    setShared([])
    reader.current?.do(
      w.kind === 'save' ? { kind: 'keep' } : { kind: 'find', wanted: Object.values(w.pieces).map((p) => ({ slot: p.slot, set: p.set, substats: p.substats })) },
    )
    if (!sharing) void share()
  }
  const finish = () => {
    reader.current?.do({ kind: 'off' })
    setWork({ kind: 'none' })
    setMessage(null)
  }
  const piecesOf = (b: Loadout) => Object.fromEntries(Object.entries(b.pieces).flatMap(([slot, id]) => (byId.has(id) ? [[slot, byId.get(id)!]] : []))) as Record<string, GearPiece>

  const save = (editing?: Loadout) =>
    begin(
      { kind: 'save', editing, got: editing ? piecesOf(editing) : {}, fresh: [], asked: {}, names: editing ? [editing.character] : [] },
      { title: `Start with the ${cfg.slots[0].label}`, text: `Open ${editing ? `${editing.character}'s` : "the character's"} artifacts in the game, then the screen for switching them. Go to the next slot at every beep.` },
    )
  const equip = (build: Loadout) => {
    const pieces = piecesOf(build)
    const order = equipOrder(cfg, Object.values(pieces))
    if (!order.length) return
    const w: Equipping = { kind: 'equip', build, pieces, order, found: {}, slot: null, checked: 0, alike: 0, passed: null, wrongSet: null }
    begin(w, { title: `Go to the ${label(order[0])}`, text: `Open ${build.character}'s artifacts and filter for ${pieces[order[0]].set}. Click the first one, and the next at every beep.` })
  }

  const status = describe(state, sharing, message)
  const busy = work.kind !== 'none'
  useEffect(() => {
    if (!busy) return
    const before = document.title
    document.title = status.title
    return () => {
      document.title = before
    }
  }, [busy, status.title])

  const all = [...(builds ?? [])].sort((a, b) => a.character.localeCompare(b.character) || a.createdAt.localeCompare(b.createdAt))
  const characters = [...new Set(all.map((b) => b.character))]
  const allFound = work.kind === 'equip' && work.order.every((s) => work.found[s])
  return (
    <section className="loadouts">
      <h3>Artifact builds</h3>
      <p className="hint">
        Saves the artifacts a character is wearing by reading them off your screen, and helps you find them again. You do all the clicking in the game. The picture never leaves your device. The game has to be in English.
      </p>
      {!canShareScreen() && <p className="hint">This browser can't share a window, so builds can be looked at here but not saved or found.</p>}
      <div className="recruit-actions">
        {canShareScreen() && !busy && (
          <button className="primary" onClick={() => save()}>
            Save a build
          </button>
        )}
        {busy && <button onClick={finish}>{allFound ? 'Done' : 'Cancel'}</button>}
        {busy && !sharing && state.kind !== 'starting' && (
          <button className="primary" onClick={() => void share()}>
            Share game window
          </button>
        )}
        {sharing && (
          <button
            onClick={() => {
              reader.current?.stop()
              setSharing(false)
              setState({ kind: 'idle' })
            }}
          >
            Stop sharing
          </button>
        )}
      </div>
      {busy && (
        <div role="status" className={`gear-status ${status.look ?? ''}`}>
          <b>{status.title}</b>
          <p>{status.text}</p>
          {work.kind === 'save' && status.ask && work.asked[status.ask] && (
            <div className="recruit-actions">
              <button className="primary" onClick={() => acceptAsked(status.ask!)}>
                Use it anyway
              </button>
            </div>
          )}
          {work.kind === 'equip' && work.wrongSet && work.slot && status.look === 'miss' && (
            <p className="gear-wrong">
              Wrong set: this is {work.wrongSet}. You need <b className="unit">{work.pieces[work.slot].set}</b>. Check the set filter.
            </p>
          )}
          {work.kind === 'equip' && work.checked > 0 && !work.wrongSet && status.look === 'miss' && (
            <p className="hint">
              {work.checked} checked{work.alike >= cfg.substatCount - 1 ? `, and one had ${work.alike} of ${cfg.substatCount} substats right` : ''}. At the end of the list? Then it was rerolled or is gone: put on another and use “Edit” on this build.
            </p>
          )}
        </div>
      )}
      {work.kind === 'save' && (
        <SaveForm
          key={work.editing?.id ?? 'new'}
          cfg={cfg}
          work={work}
          builds={all}
          onUse={acceptAsked}
          onSave={async (character, name) => {
            const changes = await saveLoadout(gameId, { id: work.editing?.id, character, name }, Object.values(work.got).map(({ slot, set, main, stars, substats }) => ({ slot, set, main, stars, substats })))
            finish()
            setShared(changes)
          }}
        />
      )}
      {work.kind === 'equip' && <PieceList cfg={cfg} order={work.order} pieces={work.pieces} now={nextSlot(work)} marks={work.found} />}
      {busy && sharing && (
        <p className="hint">
          Something read wrong?{' '}
          <button className="link" onClick={() => reader.current?.lastSeen && savePicture(reader.current.lastSeen)}>
            Save a picture of what the app sees
          </button>
        </p>
      )}
      {shared.length > 0 && (
        <div className="gear-status warn">
          <p>
            {shared.length === 1 ? 'An artifact you replaced is' : `${shared.length} artifacts you replaced are`} also in {[...new Set(shared.flatMap((c) => c.in.map((l) => `${l.character}: ${l.name}`)))].join(', ')}. Use the new {shared.length === 1 ? 'one' : 'ones'} there too?
          </p>
          <div className="recruit-actions">
            <button
              className="primary"
              onClick={async () => {
                await applyShared(gameId, shared)
                setShared([])
              }}
            >
              Update those too
            </button>
            <button onClick={() => setShared([])}>Leave them</button>
          </div>
        </div>
      )}
      {!busy &&
        characters.map((character) => (
          <div key={character} className="loadout-group">
            <h4>{character}</h4>
            <ul className="loadout-list">
              {all
                .filter((b) => b.character === character)
                .map((b) => {
                  const pieces = piecesOf(b)
                  return (
                    <li key={b.id}>
                      <div className="loadout-head">
                        <div>
                          <b>{b.name}</b>
                          <br />
                          <small>
                            {setCounts(Object.values(pieces))
                              .map(([set, n]) => `${n} ${set}`)
                              .join(' + ')}
                          </small>
                        </div>
                        <div className="loadout-buttons">
                          {canShareScreen() && (
                            <>
                              <button className="primary" onClick={() => equip(b)}>
                                Equip
                              </button>
                              <button onClick={() => save(b)}>Edit</button>
                            </>
                          )}
                          <button className="danger" onClick={async () => setDeleted(await deleteLoadout(b))}>
                            Delete
                          </button>
                        </div>
                      </div>
                      <details>
                        <summary>Artifacts</summary>
                        <PieceList cfg={cfg} order={cfg.slots.map((s) => s.id).filter((s) => pieces[s])} pieces={pieces} />
                      </details>
                    </li>
                  )
                })}
            </ul>
          </div>
        ))}
      {!busy && builds?.length === 0 && <p>No builds yet.</p>}
      {deleted && (
        <UndoBar change={deleted} ms={10_000} onClose={() => setDeleted(null)}>
          <span>
            Deleted {deleted.loadout.character}: {deleted.loadout.name}
          </span>
          <button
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

/** What the big box says: trouble with the picture first, then how the work is going. */
function describe(s: GearState, sharing: boolean, message: Message | null): Message {
  if (s.kind === 'starting' && !sharing) return { title: 'Getting ready…', text: message?.text ?? '' }
  if (s.kind === 'error') return { title: 'Problem', text: s.message, look: 'warn' }
  if (!sharing) return { title: 'Not sharing', text: s.kind === 'idle' && s.note ? s.note : 'Share the game window to go on.', look: 'warn' }
  if (s.kind === 'paused') return { title: 'Paused', text: 'No picture is coming. Is the game minimized?', look: 'warn' }
  return message ?? { title: '', text: '' }
}

function SaveForm({ cfg, work, builds, onUse, onSave }: { cfg: GearConfig; work: Saving; builds: Loadout[]; onUse: (slot: string) => void; onSave: (character: string, name: string) => Promise<void> }) {
  const [typed, setTyped] = useState<{ character?: string; name?: string }>({ character: work.editing?.character, name: work.editing?.name })
  const nameBox = useRef<HTMLInputElement>(null)
  const read = likelyName(work.names)
  // Another build's spelling wins over a letter read wrong.
  const character = typed.character ?? builds.find((b) => similarNames(b.character, read))?.character ?? read
  const count = builds.filter((b) => b.character === character).length
  const name = typed.name ?? (count ? `Build ${count + 1}` : 'Main')
  const pieces = Object.keys(work.got).length
  const complete = work.fresh.length === cfg.slots.length
  useEffect(() => {
    if (complete) nameBox.current?.select()
  }, [complete])
  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (character.trim() && name.trim() && pieces) void onSave(character.trim(), name.trim())
  }
  return (
    <>
      <PieceList
        cfg={cfg}
        order={cfg.slots.map((s) => s.id)}
        pieces={work.got}
        marks={Object.fromEntries(work.fresh.map((s) => [s, 'read']))}
        now={cfg.slots.find((s) => !work.fresh.includes(s.id) && !work.asked[s.id])?.id}
        extra={Object.fromEntries(
          Object.entries(work.asked).map(([slot, { piece, wearer }]) => [
            slot,
            <div key={slot} className="gear-asked">
              <small>
                {wearer ? `Worn by ${wearer}` : 'Worn by nobody'}: {piece.set}
              </small>
              <button type="button" onClick={() => onUse(slot)}>
                Use it anyway
              </button>
            </div>,
          ]),
        )}
      />
      <form className="loadout-form" onSubmit={submit}>
        <label>
          Character
          <input value={character} placeholder={pieces ? 'Type the name' : undefined} onChange={(e) => setTyped({ ...typed, character: e.target.value })} />
        </label>
        <label>
          Build name
          <input ref={nameBox} value={name} onChange={(e) => setTyped({ ...typed, name: e.target.value })} />
        </label>
        <button className="primary" disabled={!pieces || !character.trim() || !name.trim()}>
          {pieces && pieces < cfg.slots.length ? `Save with ${pieces} of ${cfg.slots.length}` : 'Save build'}
        </button>
      </form>
    </>
  )
}

/** The panel as the reader saw it, as a file. The account number in the corner isn't on it. */
function savePicture(p: SeenPiece) {
  const canvas = document.createElement('canvas')
  canvas.width = p.picture.width
  canvas.height = p.picture.height
  canvas.getContext('2d')!.putImageData(p.picture, 0, 0)
  canvas.toBlob((blob) => {
    if (!blob) return
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = 'artifact.png'
    link.click()
    URL.revokeObjectURL(link.href)
  })
}
