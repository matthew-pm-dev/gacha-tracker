import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { betaPlan } from '../calc/beta'
import { ownerOf, ownersOf } from '../calc/loadouts'
import { deleteBeta, tagPieces } from '../db/beta'
import { db } from '../db/db'
import { setGameSetting, useGameSettings } from '../db/settings'
import type { GameId } from '../games/types'
import { formatDate, toISODate } from '../lib/dates'
import { ArtifactRow } from './ArtifactRow'
import { pieceName, type GearGame } from './gearText'
import { usePicking } from './usePicking'

/** The switch for beta mode, with an explanation. What it does is in calc/beta.ts. */
export function BetaSwitch({ gameId, on }: { gameId: GameId; on: boolean }) {
  return (
    <span className="beta-switch">
      <button type="button" role="switch" aria-checked={on} className="switch" onClick={() => void setGameSetting(gameId, 'betaMode', !on)}>
        Beta mode
        <span className="track" aria-hidden="true" />
      </button>
      <button type="button" className="help" aria-label="About beta mode" popoverTarget="beta-help">
        i
      </button>
      <div id="beta-help" popover="auto" className="popover beta-help">
        <b>Beta mode</b>
        <p>For a beta account that's a copy of your live one.</p>
        <ul>
          <li>
            <b>On:</b> new artifacts, builds, sets and characters are tagged as beta. Changing a live build saves a beta copy, and the live one stays as it is.
          </li>
          <li>
            <b>Off:</b> anything beta is grayed out and can't be equipped or picked. It's all kept for when you turn this back on.
          </li>
          <li>
            <b>Read again while off:</b> a beta artifact you add to a live build becomes a live one.
          </li>
          <li>
            <b>Beta data:</b> change tags by hand, or delete everything beta at once.
          </li>
        </ul>
      </div>
    </span>
  )
}

/** Rows drawn at once. There can be hundreds of artifacts, and what's looked for is mostly new. */
const ROWS = 60

/** Tags artifacts by hand, and deletes everything that's tagged. */
export function BetaData({ game, onClose }: { game: GearGame; onClose: () => void }) {
  const { gameId } = game
  const { customSets: sets } = useGameSettings(gameId)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const data = useLiveQuery(async () => {
    const [gear, builds, roster] = await Promise.all([db.gear.where({ gameId }).toArray(), db.loadouts.where({ gameId }).toArray(), db.roster.where({ gameId }).toArray()])
    return { gear, builds, roster }
  }, [gameId])
  const [show, setShow] = useState<'all' | 'beta' | 'live'>('all')
  const [text, setText] = useState('')
  const [rows, setRows] = useState(ROWS)
  const [deleting, setDeleting] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const { gear, builds, roster } = data ?? { gear: [], builds: [], roster: [] }
  const plan = betaPlan({ gear, builds, roster, sets })
  const wanted = text.trim().toLowerCase()
  const found = gear
    .filter((p) => show === 'all' || (show === 'beta') === !!p.beta)
    .map((p) => ({ ...p, owners: ownersOf(builds, p.id) }))
    .filter((p) => !wanted || [p.set, pieceName(game, p), ...p.owners.flatMap((o) => [o.owner, ...o.builds])].some((t) => t.toLowerCase().includes(wanted)))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
  const shown = found.slice(0, rows)
  const days = [...new Set(shown.map((p) => toISODate(new Date(p.createdAt))))].map((day) => ({ day, pieces: shown.filter((p) => toISODate(new Date(p.createdAt)) === day) }))
  const picking = usePicking(shown.map((p) => p.id), picked, setPicked)
  // Nothing that's out of sight stays selected.
  const list = (change: () => void) => {
    change()
    setPicked([])
    setRows(ROWS)
  }
  const tag = async (beta: boolean) => {
    await tagPieces(picked, beta)
    setPicked([])
  }
  const nothing = !plan.pieces.length && !plan.builds.length && !plan.sets.length && !plan.characters.length
  const close = () => dialog.current?.close()
  return (
    <dialog ref={dialog} className="custom-sets beta-data" onClose={onClose}>
      <div className="purchase-form">
        <div className="form-head">
          <h2>{deleting ? 'Delete all beta data?' : 'Beta data'}</h2>
          <button type="button" className="icon" onClick={close} aria-label="Close">
            ✕
          </button>
        </div>
        {deleting ? (
          <>
            <ul className="beta-plan">
              {plan.builds.length > 0 && <Going count={plan.builds.length} one="build" names={plan.builds.map((l) => `${ownerOf(l)}: ${l.name}`)} />}
              {plan.pieces.length > 0 && <Going count={plan.pieces.length} one="artifact" />}
              {plan.sets.length > 0 && <Going count={plan.sets.length} one="custom set" names={plan.sets.map((s) => s.name)} />}
              {plan.characters.length > 0 && <Going count={plan.characters.length} one="character" names={plan.characters.map((r) => r.character)} />}
            </ul>
            {plan.emptied.length > 0 && <p className="hint warn">Live builds that have beta artifacts lose those: {plan.emptied.map((l) => `${ownerOf(l)}: ${l.name}`).join(', ')}.</p>}
            <p className="hint">Everything else stays, and beta mode is turned off. A restore point is made first.</p>
            <div className="recruit-actions">
              <button
                type="button"
                className="danger"
                onClick={async () => {
                  await deleteBeta(gameId)
                  close()
                }}
              >
                Delete all beta data
              </button>
              <button type="button" onClick={() => setDeleting(false)}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="hint">Click artifacts to change whether they're beta. A whole build is tagged with its own button, on the character's page.</p>
            <div className="beta-filter">
              <div className="seg" role="group" aria-label="Shown">
                {(['all', 'beta', 'live'] as const).map((id) => (
                  <button key={id} type="button" aria-pressed={show === id} className={show === id ? 'active' : ''} onClick={() => list(() => setShow(id))}>
                    {{ all: 'All', beta: 'Beta', live: 'Live' }[id]}
                  </button>
                ))}
              </div>
              <input type="search" value={text} placeholder="Search by set, character or build" aria-label="Search by set, character or build" onChange={(e) => list(() => setText(e.target.value))} />
            </div>
            {days.map(({ day, pieces }) => {
              const ids = pieces.map((p) => p.id)
              const all = ids.every(picking.has)
              return (
                <div key={day} className="unknown-group" role="group" aria-label={`Saved ${formatDate(day)}`}>
                  <div className="group-head">
                    <span>Saved {formatDate(day)}</span>
                    <button type="button" className="link" onClick={() => picking.change(ids, !all)}>
                      {all ? 'Select none' : 'Select all'}
                    </button>
                  </div>
                  {pieces.map((p) => (
                    <ArtifactRow key={p.id} game={game} piece={p} picking={picking}>
                      <span>{p.set}</span>
                      <span>{p.owners.map((o) => o.owner).join(', ')}</span>
                    </ArtifactRow>
                  ))}
                </div>
              )
            })}
            {data && !found.length && <p>{gear.length ? 'No artifact matches.' : 'No artifacts saved yet.'}</p>}
            {found.length > shown.length && (
              <button type="button" onClick={() => setRows(rows + ROWS)}>
                Show older ones ({found.length - shown.length})
              </button>
            )}
            <div className="recruit-actions stuck">
              <button type="button" className="primary" disabled={!picked.length} onClick={() => void tag(true)}>
                Tag as beta
              </button>
              <button type="button" disabled={!picked.length} onClick={() => void tag(false)}>
                Tag as live
              </button>
              <button type="button" className="danger" disabled={nothing} onClick={() => setDeleting(true)}>
                Delete all beta data…
              </button>
              <small className="muted why">{picked.length ? `${picked.length} selected` : 'Select some first'}</small>
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}

function Going({ count, one, names = [] }: { count: number; one: string; names?: string[] }) {
  return (
    <li>
      <b>
        {count} {count === 1 ? one : `${one}s`}
      </b>
      {names.length > 0 && `: ${names.slice(0, 8).join(', ')}${names.length > 8 ? ` and ${names.length - 8} more` : ''}`}
    </li>
  )
}
