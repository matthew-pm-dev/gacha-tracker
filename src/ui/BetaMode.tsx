import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useRef, useState } from 'react'
import { betaPlan, taggable } from '../calc/beta'
import { ownerOf, ownersOf } from '../calc/loadouts'
import { deleteBeta, setAdvanced, setBetaMode, tagPieces } from '../db/beta'
import { db } from '../db/db'
import { useGameSettings } from '../db/settings'
import type { GearWords } from '../games/gear/types'
import type { GameId } from '../games/types'
import { formatDate, toISODate } from '../lib/dates'
import { ArtifactRow } from './ArtifactRow'
import { staysLive } from './betaText'
import { pieceName, type GearGame } from './gearText'
import { setNotice } from './notices'
import { usePicking } from './usePicking'

/** The switch for beta mode, with an explanation. What it does is in calc/beta.ts. */
export function BetaSwitch({ gameId, words, on }: { gameId: GameId; words: GearWords; on: boolean }) {
  return (
    <span className="beta-switch">
      <button type="button" role="switch" aria-checked={on} className="switch" onClick={() => void setBetaMode(gameId, !on)}>
        Beta mode
        <span className="track" aria-hidden="true" />
      </button>
      <button type="button" className="help" aria-label="About beta mode" popoverTarget="beta-help">
        i
      </button>
      <div id="beta-help" popover="auto" className="popover beta-help">
        <b>Beta mode</b>
        <p>For a beta account that's a copy of your live one.</p>
        <p>It lets you manage both accounts in one place. Whatever you only have on the beta gets a tag, so it doesn't get mixed in with your live data and is easy to clean up when the beta ends. Beta builds can use your live {words.pieces} too, but live builds can't use beta ones.</p>
        <ul>
          <li>
            <b>On:</b> new {words.pieces}, builds, teams, sets and {words.characters} are tagged as beta. Changing a live build or team saves a beta copy, and the live one stays as it is.
          </li>
          <li>
            <b>Off:</b> anything beta is grayed out and can't be equipped or picked. It's all kept for when you turn this back on.
          </li>
          <li>
            <b>Fixing mistakes:</b> {words.pieces} in beta builds have a Live/Beta switch, in case you saved one with the wrong tag.
          </li>
          <li>
            <b>When the beta is over:</b> open “Manage beta” and choose “Delete everything beta” to remove all that's tagged as beta at once. <b>All your live data stays</b>, including anything live you've added since you first turned on beta mode.
          </li>
        </ul>
        <div className="beta-disable">
          <button
            type="button"
            onClick={async () => {
              await setAdvanced(false)
              setNotice('Beta mode and custom sets are now hidden. To get them back, turn on “Advanced features” in “Backups & settings”.')
            }}
          >
            Disable this feature
          </button>
          <small className="muted">Also hides “Custom sets”. You can turn it back on later.</small>
        </div>
      </div>
    </span>
  )
}

/** Rows drawn at once. There can be hundreds of artifacts, and what's looked for is mostly new. */
const ROWS = 60

/** Tags artifacts by hand, and deletes everything that's tagged. */
export function ManageBeta({ game, onClose }: { game: GearGame; onClose: () => void }) {
  const { gameId } = game
  const { customSets: sets, betaSince, teams } = useGameSettings(gameId)
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => dialog.current?.showModal(), [])
  const data = useLiveQuery(async () => {
    const [gear, builds, roster] = await Promise.all([db.gear.where({ gameId }).toArray(), db.loadouts.where({ gameId }).toArray(), db.roster.where({ gameId }).toArray()])
    return { gear, builds, roster }
  }, [gameId])
  const { words } = game.cfg
  const [show, setShow] = useState<'beta' | 'live' | 'all'>('beta')
  const [text, setText] = useState('')
  const [rows, setRows] = useState(ROWS)
  const [deleting, setDeleting] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  /** Why some weren't tagged. */
  const [refused, setRefused] = useState('')
  const { gear, builds, roster } = data ?? { gear: [], builds: [], roster: [] }
  const plan = betaPlan({ gear, builds, roster, sets, teams })
  const wanted = text.trim().toLowerCase()
  const listed = taggable(gear, show, betaSince)
  const found = listed
    .map((p) => ({ ...p, owners: ownersOf(builds, p.id) }))
    .filter((p) => !wanted || [p.set, pieceName(game, p), ...p.owners.flatMap((o) => [o.owner, ...o.builds])].some((t) => t.toLowerCase().includes(wanted)))
  const shown = found.slice(0, rows)
  const days = [...new Set(shown.map((p) => toISODate(new Date(p.createdAt))))].map((day) => ({ day, pieces: shown.filter((p) => toISODate(new Date(p.createdAt)) === day) }))
  const picking = usePicking(shown.map((p) => p.id), picked, setPicked)
  // Nothing that's out of sight stays selected.
  const list = (change: () => void) => {
    change()
    setRefused('')
    setPicked([])
    setRows(ROWS)
  }
  const tag = async (beta: boolean) => {
    const live = await tagPieces(picked, beta)
    const kept = picked.filter((id) => live.some((l) => Object.values(l.pieces).includes(id)))
    setRefused(kept.length ? staysLive(game.cfg, kept.length, live) : '')
    setPicked([])
  }
  const nothing = !plan.pieces.length && !plan.builds.length && !plan.sets.length && !plan.characters.length && !plan.teams.length
  const close = () => dialog.current?.close()
  return (
    <dialog ref={dialog} className="custom-sets beta-data" onClose={onClose}>
      <div className="purchase-form">
        <div className="form-head">
          <h2>{deleting ? 'Delete everything beta?' : 'Manage beta'}</h2>
          <button type="button" className="icon" onClick={close} aria-label="Close">
            ✕
          </button>
        </div>
        {deleting ? (
          <>
            <ul className="beta-plan">
              {plan.builds.length > 0 && <Going count={plan.builds.length} one="build" names={plan.builds.map((l) => `${ownerOf(l)}: ${l.name}`)} />}
              {plan.teams.length > 0 && <Going count={plan.teams.length} one="team" names={plan.teams.map((t) => t.name)} />}
              {plan.pieces.length > 0 && <Going count={plan.pieces.length} one={words.piece} many={words.pieces} />}
              {plan.sets.length > 0 && <Going count={plan.sets.length} one="custom set" names={plan.sets.map((s) => s.name)} />}
              {plan.characters.length > 0 && <Going count={plan.characters.length} one={words.character} many={words.characters} names={plan.characters.map((r) => r.character)} />}
            </ul>
            {plan.emptied.length > 0 && <p className="hint warn">Live builds that have beta {words.pieces} lose those: {plan.emptied.map((l) => `${ownerOf(l)}: ${l.name}`).join(', ')}.</p>}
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
                Delete everything beta
              </button>
              <button type="button" onClick={() => setDeleting(false)}>
                Cancel
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="hint">Click {words.pieces} to change whether they're beta. Live ones are only listed if they were saved after you first turned on beta mode. Whole builds, and single {words.pieces} in beta builds, can also be changed on the {words.character}'s page.</p>
            <div className="beta-filter">
              <div className="seg" role="group" aria-label="Shown">
                {(['beta', 'live', 'all'] as const).map((id) => (
                  <button key={id} type="button" aria-pressed={show === id} className={show === id ? 'active' : ''} onClick={() => list(() => setShow(id))}>
                    {{ all: 'All', beta: 'Beta', live: 'Live' }[id]}
                  </button>
                ))}
              </div>
              <input type="search" value={text} placeholder={`Search by set, ${words.character} or build`} aria-label={`Search by set, ${words.character} or build`} onChange={(e) => list(() => setText(e.target.value))} />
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
            {data && !found.length && <p>{listed.length ? `No ${words.piece} matches.` : show === 'live' ? `No live ${words.pieces} saved since you turned on beta mode.` : show === 'beta' ? `No beta ${words.pieces}.` : 'Nothing to list yet.'}</p>}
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
                Delete everything beta…
              </button>
              {refused && (
                <p className="hint warn" role="status">
                  {refused}
                </p>
              )}
              <small className="muted why">{picked.length ? `${picked.length} selected` : 'Select some first'}</small>
            </div>
          </>
        )}
      </div>
    </dialog>
  )
}

function Going({ count, one, many = `${one}s`, names = [] }: { count: number; one: string; many?: string; names?: string[] }) {
  return (
    <li>
      <b>
        {count} {count === 1 ? one : many}
      </b>
      {names.length > 0 && `: ${names.slice(0, 8).join(', ')}${names.length > 8 ? ` and ${names.length - 8} more` : ''}`}
    </li>
  )
}
