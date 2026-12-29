import { Fragment, useId, useState } from 'react'
import { Link } from 'react-router-dom'
import { cardParts, cardRows, endsThisWeek, foldRows, foldsFor, groupRows, isNew, LATE_MS, openRows, PART_NAMES, PRESSING_MS, upcomingRows, urgentLines, type CardRow, type CardSize, type SeenRound } from '../calc/eventcards'
import { formatTimeLeft, LAST_MS, type EventMark, type ShownEvent } from '../calc/events'
import { nextPatch } from '../calc/patches'
import type { EventsConfig } from '../games/events/types'
import { gamePath } from '../games/tabs'
import type { GameConfig } from '../games/types'
import { VERSIONS } from '../games/versions'
import { todayISO } from '../lib/dates'
import { gameCard } from './artBackground'
import { TipRow } from './EventTip'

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

const opensIn = (e: ShownEvent, now: number) => (e.startUnknown ? 'date unknown' : `in ${timeTo(e.start, now)}`)

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** Two of the user's own entries can have the same name. */
const rowKey = (r: CardRow) => r.event?.custom?.id ?? `${r.full} ${r.event?.start}`

/** Its color: the status, or green when it ends within 7 days. */
const look = (r: CardRow, now: number) => (endsThisWeek(r, now) ? `${r.status} week` : r.status)

/** What an event is, what it gives and until when, for its tooltip. */
function tipOf(row: CardRow, sections: EventsConfig['sections']) {
  const e = row.event
  const kind = e?.shopOnly ? 'Shop for event rewards' : [sections.find((s) => s.id === e?.section)?.name, e?.tag].filter(Boolean).join(' · ')
  const when = [e?.status === 'upcoming' && !e.startUnknown && `From ${full(e.start)}`, row.end && `${e?.stays ? 'Patch ends' : 'Until'} ${full(row.end)}`].filter((x) => !!x) as string[]
  return { name: row.full, kind, notes: [row.context === 'done' && 'Done, but not everything under it', e?.progress && `${e.progress.part}: ${e.progress.done} of ${e.progress.tasks} done`, e?.reward].filter((x) => !!x) as string[], when }
}

export type MarkEvent = (event: ShownEvent, mark: 'done' | 'ignored') => void

/** One game's events on the Overview: what still needs doing. The whole card goes to the game's Events tab. Give it another `key` when `size` changes, so it folds for the new one. */
export function EventCard({ game, events, marks, now, size, onMark, seen, onSeen }: { game: GameConfig; events: EventsConfig | undefined; marks: EventMark[]; now: number; size: CardSize; onMark: MarkEvent; seen: SeenRound[]; onSeen: (event: ShownEvent) => void }) {
  const to = gamePath(game, 'events')
  const open = events ? groupRows(openRows(events, now, marks, VERSIONS[game.id]), now) : []
  // Only chosen when the card loads: ticking things off shouldn't turn a fold into rows, or rows into a fold.
  const [folds] = useState(() => foldsFor(open, now, size.rows))
  /** Everything on the card, until the next visit. */
  const [expanded, setExpanded] = useState(false)
  const all = foldRows(open, folds, now)
  const { rows: some, more, moreSoon } = cardRows(all, now, size)
  const rows = expanded ? all : some
  return (
    <div {...gameCard(game.id)}>
      <h2>
        <Link to={to} className="card-link">
          {game.name}
        </Link>
      </h2>
      {rows.length ? (
        cardParts(rows).map((part) => (
          <div key={part.id} className="part">
            <div className="part-name" aria-hidden="true">
              {PART_NAMES[part.id]}
            </div>
            <ul className="card-events" aria-label={PART_NAMES[part.id]}>
              {part.rows.map((r) => (
                <Group key={r.fold?.id ?? rowKey(r)} row={r} sections={events!.sections} to={to} now={now} onMark={onMark} seen={seen} onSeen={onSeen} />
              ))}
            </ul>
          </div>
        ))
      ) : (
        <CaughtUp game={game} events={events} marks={marks} now={now} />
      )}
      {more > 0 && (
        <button type="button" className="card-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          {expanded ? (
            'Show less'
          ) : (
            <>
              +{more} more{moreSoon > 0 && <span className="more-soon">, {moreSoon} ending within 7 days</span>}
            </>
          )}
        </button>
      )}
    </div>
  )
}

interface RowProps {
  row: CardRow
  sections: EventsConfig['sections']
  to: string
  now: number
  onMark: MarkEvent
  /** New rounds the user has already pointed at. */
  seen: SeenRound[]
  onSeen: (event: ShownEvent) => void
}

/** Several events in one row, which opens to show and mark them. It starts closed on every visit. */
function Fold({ row, fold, sections, to, now, onMark, seen, onSeen }: RowProps & { fold: NonNullable<CardRow['fold']> }) {
  const [open, setOpen] = useState(false)
  const id = useId()
  return (
    <li className={`fold ${look(row, now)}`}>
      <button type="button" className="fold-row" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)} title={fold.rows.flatMap((r) => [r.full, ...(r.subs ?? []).map((s) => s.full)]).join('\n')}>
        <span className="fold-name">{row.name}</span>
        {isNew(row, now, seen) && <NewTag />}
        <svg viewBox="0 0 16 10" width="10" height="7" aria-hidden="true">
          <path d="M2 2l6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span className="time">{row.end ? timeTo(row.end, now) : ''}</span>
      </button>
      <ul id={id} hidden={!open}>
        {fold.rows.map((r) => (
          <Group key={rowKey(r)} row={r} sections={sections} to={to} now={now} onMark={onMark} seen={seen} onSeen={onSeen} />
        ))}
      </ul>
    </li>
  )
}

/** An event with the user's entries that are part of it. */
function Group({ row, ...rest }: RowProps) {
  return (
    <Fragment>
      <Row row={row} {...rest} />
      {row.subs?.map((s) => (
        <Row key={rowKey(s)} row={s} {...rest} />
      ))}
    </Fragment>
  )
}

/** On content that just started over, until the user points at it. */
const NewTag = () => <span className="new-tag">New</span>

function Row({ row, sections, to, now, onMark, seen, onSeen }: RowProps) {
  const { event } = row
  if (row.fold) return <Fold row={row} fold={row.fold} sections={sections} to={to} now={now} onMark={onMark} seen={seen} onSeen={onSeen} />
  const upcoming = row.status === 'upcoming'
  const fresh = !!event && isNew(row, now, seen)
  return (
    <TipRow className={`${look(row, now)}${row.parent ? ' sub' : ''}${row.context ? ` context ${row.context}` : ''}`} to={to} label={`${row.context === 'done' ? '✓ ' : ''}${row.name}`} tip={tipOf(row, sections)} onSeen={fresh ? () => onSeen(event) : undefined}>
      {fresh && <NewTag />}
      {event && !row.context && (
        <span className="mark-buttons">
          {!upcoming && (
            <button type="button" onClick={() => onMark(event, 'done')} title="Done" aria-label={`Done: ${row.full}`}>
              ✓
            </button>
          )}
          <button type="button" onClick={() => onMark(event, 'ignored')} title={event.custom ? 'Take off the Overview (it stays on the Events tab)' : 'Hide (this time only)'} aria-label={`${event.custom ? 'Take off the Overview' : 'Hide'}: ${row.full}`}>
            ✕
          </button>
        </span>
      )}
      <span className="time">{upcoming ? opensIn(event!, now) : row.end ? timeTo(row.end, now) : 'no end date'}</span>
    </TipRow>
  )
}

/** Nothing left to do: what's coming, or else when the next patch is. */
function CaughtUp({ game, events, marks, now }: { game: GameConfig; events: EventsConfig | undefined; marks: EventMark[]; now: number }) {
  const coming = events ? upcomingRows(events, now, marks) : []
  const patch = coming.length ? null : nextPatch(VERSIONS[game.id], todayISO())
  return (
    <>
      <span className="caught-up">✓ All caught up</span>
      {coming.length > 0 && (
        <>
          <span className="muted small">Coming up</span>
          <ul className="card-events">
            {coming.map((r) => (
              <TipRow key={rowKey(r)} className="upcoming" to={gamePath(game, 'events')} label={r.name} tip={tipOf(r, events!.sections)}>
                <span className="time">{opensIn(r.event!, now)}</span>
              </TipRow>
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
          <li key={rowKey(r)} className={r.status === 'last' ? 'last' : 'soon'}>
            <span className="name" title={r.full}>
              {r.parent ? r.full : r.name}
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
            <b className={left <= LAST_MS ? 'last' : left <= LATE_MS ? 'soon' : left < PRESSING_MS ? 'week' : undefined}>{timeTo(l.end, now)}</b>
            <Link to={gamePath(l.game, 'events')}>{l.rows.length > 1 ? `${l.rows.length} events: ${names}` : names}</Link>
            <span className="tag">{l.game.name}</span>
          </p>
        )
      })}
    </div>
  )
}
