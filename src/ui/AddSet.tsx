import { useEffect, useRef, useState } from 'react'
import { checkSet, placeFor, SET_STYLES, tidySet, withFound, withOneName, type CustomSet, type SetStyle, type UnknownPiece } from '../calc/customsets'
import { saveCustomSet } from '../db/customsets'
import { newId } from '../lib/id'
import { PlaceholderIcon } from './GearPieces'
import type { GearGame } from './gearText'
import type { UnknownPieces } from './useUnknownPiece'

/** The placeholder pictures to choose from. */
export function StylePicker({ game, slot, value, onChange }: { game: GearGame; slot: string; value: SetStyle; onChange: (style: SetStyle) => void }) {
  return (
    <div className="set-styles" role="radiogroup" aria-label="Placeholder picture">
      {SET_STYLES.map((style) => (
        <label key={style} title={style}>
          <input type="radio" name="style" checked={value === style} aria-label={style} onChange={() => onChange(style)} />
          <PlaceholderIcon game={game} style={style} slot={slot} />
        </label>
      ))}
    </div>
  )
}

/**
 * Adds a piece the reader didn't know to a set of the player's own. Only asks for the set's name and picture: with the
 * name of one they have, it goes into that one, and the other pieces add themselves when they're read.
 */
function AddForm({ game, found, onClose }: { game: GearGame; found: UnknownPiece; onClose: (saved: boolean) => void }) {
  const mine = game.sets.filter((s): s is CustomSet => !!s.style)
  const [id] = useState(newId)
  const [name, setName] = useState(() => {
    const place = placeFor(game.sets, found)
    return (place.kind === 'ask' && place.likely?.name) || (found.set ?? '')
  })
  const [style, setStyle] = useState<SetStyle>()
  const box = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!box.current?.value) box.current?.focus()
  }, [])
  const { numbered, slots, words } = game.cfg
  const added = withFound(mine, found, { id, name, style })
  const draft = numbered ? withOneName(added, slots.map((s) => s.id)) : added
  const old = mine.find((s) => s.id === draft.id)
  const before = old?.pieces[found.slot]
  const { error, notes } =
    numbered && old ? { error: `You have this set already. Click another ${words.piece} and then this one to read it again.`, notes: [] } : checkSet(draft, game.sets.filter((s) => s !== old), numbered)
  const slot = slots.find((s) => s.id === found.slot)?.label ?? found.slot
  return (
    <form
      className="purchase-form"
      onSubmit={async (e) => {
        e.preventDefault()
        if (error) return
        await saveCustomSet(game.gameId, { ...tidySet(draft), ...(game.beta && !old && { beta: true }) })
        onClose(true)
      }}
    >
      <div className="form-head">
        <h2>{numbered ? 'Add a custom set' : 'Add to a custom set'}</h2>
        <button type="button" className="icon" onClick={() => onClose(false)} aria-label="Close">
          ✕
        </button>
      </div>
      {!numbered && (
        <p className="found-piece">
          {slot}: <b>{found.name}</b>
        </p>
      )}
      <label>
        Set name
        <input ref={box} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <StylePicker game={game} slot={found.slot} value={draft.style} onChange={setStyle} />
      <p className="hint">{numbered ? 'Exactly as in the game: the app recognizes the set by it.' : "Each slot takes a bit longer the first time it's read."}</p>
      {[...(!numbered && before && before !== found.name ? [`This replaces “${before}” in your set.`] : []), ...notes].map((n) => (
        <p key={n} className="hint warn">
          {n}
        </p>
      ))}
      <div className="recruit-actions">
        <button className="primary" disabled={!!error}>
          {old && !numbered ? 'Add to this set' : 'Save set'}
        </button>
        <button type="button" onClick={() => onClose(false)}>
          Cancel
        </button>
        {error && <small className="muted why">{error}</small>}
      </div>
    </form>
  )
}

/** The form on the page. */
export function AddSetDialog({ game, pieces }: { game: GearGame; pieces: UnknownPieces }) {
  const { adding } = pieces
  return adding?.place === 'page' ? <Dialog key={adding.found.name} game={game} found={adding.found} onClose={pieces.close} /> : null
}

function Dialog({ game, found, onClose }: { game: GearGame; found: UnknownPiece; onClose: (saved: boolean) => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const saved = useRef(false)
  useEffect(() => dialog.current?.showModal(), [])
  return (
    <dialog ref={dialog} className="custom-sets" onClose={() => onClose(saved.current)}>
      <AddForm
        game={game}
        found={found}
        onClose={(done) => {
          saved.current = done
          dialog.current?.close()
        }}
      />
    </dialog>
  )
}

/** The form in the overlay, in place of everything else there: a browser only allows one such window. */
export function AddSetOverlay({ game, pieces: { adding, close } }: { game: GearGame; pieces: UnknownPieces }) {
  if (!adding) return null
  return (
    // Escape cancels, like in a dialog.
    <div className="float-add custom-sets" onKeyDown={(e) => e.key === 'Escape' && close(false)}>
      <AddForm key={adding.found.name} game={game} found={adding.found} onClose={close} />
    </div>
  )
}

/** With the message about a piece the app doesn't know. `one`: a set has only one name, so there's nothing to add to one that's there. */
export function AddUnknown({ pieces, place, one }: { pieces: UnknownPieces; place: 'page' | 'overlay'; one?: boolean }) {
  if (!pieces.unknown) return null
  return (
    <button type="button" className="primary add-unknown" onClick={() => pieces.add(place)}>
      {one ? 'Add a custom set' : 'Add to a custom set'}
    </button>
  )
}
