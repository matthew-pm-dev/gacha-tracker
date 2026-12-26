import { useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { cardParts, cardRows, foldRows, foldsFor, LATE_MS, openRows, upcomingRows, urgentLines, type CardRow } from '../calc/eventcards'
import { formatTimeLeft, LAST_MS, type EventMark, type ShownEvent } from '../calc/events'
import { nextPatch } from '../calc/patches'
import { gamePath } from '../games/tabs'
import type { GameConfig } from '../games/types'
import { VERSIONS } from '../games/versions'
import { todayISO } from '../lib/dates'

const DAY = 86_400_000
const WEEK = 7 * DAY
const full = (iso: string) => new Date(iso).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })
const shortDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
}

/** Hours only matter near the end: "12d", "5d 4h", "20m". */
const timeTo = (iso: string, now: number) => {
  const ms = Date.parse(iso) - now
  return ms >= WEEK ? `${Math.floor(ms / DAY)}d` : formatTimeLeft(ms)
}

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

export type MarkEvent = (event: ShownEvent, mark: 'done' | 'ignored') => void

/** One game's events on the Overview: what still needs doing. The whole card goes to the game's Events tab. */
export function EventCard({ game, marks, now, onMark }: { game: GameConfig; marks: EventMark[]; now: number; onMark: MarkEvent }) {
  const to = gamePath(game, 'events')
  const open = game.events ? openRows(game.events, now, marks) : []
  // Only chosen when the card loads: ticking things off shouldn't turn a fold into rows, or rows into a fold.
  const [folds] = useState(() => foldsFor(open))
  const { rows, more } = cardRows(foldRows(open, folds, now), now)
  return (
    <div className="game-card">
      <h2>
        <Link to={to} className="card-link">
          {game.name}
        </Link>
      </h2>
      {rows.length ? (
        cardParts(rows).map((part) => (
          <ul key={part.id} className="card-events part">
            {part.rows.map((r) => (
              <Row key={r.fold?.id ?? `${r.full} ${r.event!.start}`} row={r} to={to} now={now} onMark={onMark} />
            ))}
          </ul>
        ))
      ) : (
        <CaughtUp game={game} marks={marks} now={now} />
      )}
      {more > 0 && <span className="muted small">+{more} more</span>}
    </div>
  )
}

interface RowProps {
  row: CardRow
  to: string
  now: number
  onMark: MarkEvent
}

/** Several events in one row, which opens to show and mark them. It starts closed on every visit. */
function Fold({ row, fold, to, now, onMark }: RowProps & { fold: NonNullable<CardRow['fold']> }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <li className={`fold ${row.status}`}>
      <button type="button" className="fold-row" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} title={fold.rows.map((r) => r.full).join('\n')}>
        <span className="fold-name">{row.name}</span>
        <svg viewBox="0 0 16 10" width="10" height="7" aria-hidden="true">
          <path d="M2 2l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="time">{row.end ? timeTo(row.end, now) : ''}</span>
      </button>
      <ul id={id} hidden={!open}>
        {fold.rows.map((r) => (
          <Row key={`${r.full} ${r.event!.start}`} row={r} to={to} now={now} onMark={onMark} />
        ))}
      </ul>
    </li>
  )
}

function Row({ row, to, now, onMark }: RowProps) {
  const { event } = row
  if (row.fold) return <Fold row={row} fold={row.fold} to={to} now={now} onMark={onMark} />
  const title = [row.full, event?.reward, row.end && `Until ${full(row.end)}`].filter(Boolean).join('\n')
  return (
    <li className={row.status}>
      <Link to={to} className="name" title={title}>
        {row.name}
      </Link>
      {event && (
        <span className="mark-buttons">
          <button type="button" onClick={() => onMark(event, 'done')} title="Done" aria-label={`Done: ${row.full}`}>
            ✓
          </button>
          <button type="button" onClick={() => onMark(event, 'ignored')} title="Hide (this time only)" aria-label={`Hide: ${row.full}`}>
            ✕
          </button>
        </span>
      )}
      <span className="time">{row.end ? timeTo(row.end, now) : 'no end date'}</span>
    </li>
  )
}

/** Nothing left to do: what's coming, or else when the next patch is. */
function CaughtUp({ game, marks, now }: { game: GameConfig; marks: EventMark[]; now: number }) {
  const coming = game.events ? upcomingRows(game.events, now, marks) : []
  const patch = coming.length ? null : nextPatch(VERSIONS[game.id], todayISO())
  return (
    <>
      <span className="caught-up">✓ All caught up</span>
      {coming.length > 0 && (
        <>
          <span className="muted small">Coming up</span>
          <ul className="card-events">
            {coming.map((r) => (
              <li key={`${r.full} ${r.event!.start}`} className="upcoming">
                <span className="name" title={r.full}>
                  {r.name}
                </span>
                <span className="time">{r.event!.startUnknown ? 'date unknown' : `in ${timeTo(r.event!.start, now)}`}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      {!coming.length && (
        <span className="muted small">{patch ? `Next patch ${patch.estimated ? 'around ' : ''}${shortDate(patch.date)}` : 'Nothing announced yet'}</span>
      )}
    </>
  )
}

/** On a spending card: limited events about to end. */
export function EndingSoon({ rows, now }: { rows: CardRow[]; now: number }) {
  const shown = rows.slice(0, rows.length > 4 ? 3 : 4)
  return (
    <div className="card-ending">
      <ul className="card-events">
        {shown.map((r) => (
          <li key={`${r.full} ${r.event?.start}`} className={r.status === 'last' ? 'last' : 'soon'}>
            <span className="name" title={r.full}>
              {r.name}
            </span>
            <span className="time">{timeTo(r.end!, now)}</span>
          </li>
        ))}
      </ul>
      {rows.length > shown.length && <small className="muted">+{rows.length - shown.length} more ending</small>}
    </div>
  )
}

/** The text above the event cards: which limited events end next in any game. */
export function UrgentEvents({ games, now }: { games: { game: GameConfig; rows: CardRow[] }[]; now: number }) {
  const lines = urgentLines(games)
  const within = (ms: number) => lines.filter((l) => Date.parse(l.end) - now <= ms).reduce((n, l) => n + l.rows.length, 0)
  const today = within(LAST_MS)
  const soon = within(LATE_MS)
  return (
    <div className="overall">
      <p className="lead">
        {today ? `${count(today, 'limited event')} ${today === 1 ? 'ends' : 'end'} within a day` : soon ? 'No limited events end within a day' : 'No limited events end in the next 3 days'}
        {soon > today && `, ${soon - today}${today ? ' more' : ''} within 3 days`}.
      </p>
      {lines.slice(0, 3).map((l) => {
        const left = Date.parse(l.end) - now
        const names = l.rows.map((r) => r.full).join(', ')
        return (
          <p key={`${l.game.id} ${l.end}`} className="urgent-line" title={`${names}\nUntil ${full(l.end)}`}>
            <b className={left <= LAST_MS ? 'last' : left <= LATE_MS ? 'soon' : undefined}>{timeTo(l.end, now)}</b>
            <Link to={gamePath(l.game, 'events')}>{l.rows.length > 1 ? `${l.rows.length} events: ${names}` : names}</Link>
            <span className="tag">{l.game.name}</span>
          </p>
        )
      })}
    </div>
  )
}
