import { eventSections, formatTimeLeft, markEvent, type EventMark, type ShownEvent } from '../calc/events'
import { getGameSetting, setGameSetting, useGameSettings } from '../db/settings'
import type { EventsConfig } from '../games/events/types'
import type { GameId } from '../games/types'
import { useNow } from './hooks'

const day = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
const full = (iso: string) => new Date(iso).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })

/** What's running and coming up in the game. Dates are saved in the app; the clock does the rest. */
export function EventsView({ gameId, cfg }: { gameId: GameId; cfg: EventsConfig }) {
  const now = useNow()
  const { eventMarks } = useGameSettings(gameId)
  const setMark = async (event: ShownEvent, mark: EventMark['mark'] | null) =>
    setGameSetting(gameId, 'eventMarks', markEvent(await getGameSetting(gameId, 'eventMarks'), event, mark, Date.now()))
  return (
    <div className="events">
      {eventSections(cfg, now, eventMarks).map((s) => (
        <section key={s.id}>
          <h3>{s.name}</h3>
          {s.events.length ? (
            <ul className="event-list">
              {s.events.map((e) => (
                <EventRow key={`${e.name} ${e.start}`} event={e} now={now} onMark={(mark) => void setMark(e, mark)} />
              ))}
            </ul>
          ) : (
            <p className="hint">None announced right now.</p>
          )}
        </section>
      ))}
      <p className="hint">
        America server, shown in your time. Dates from the{' '}
        <a href={cfg.source.url} target="_blank" rel="noreferrer">
          {cfg.source.name}
        </a>{' '}
        and in-game notices, checked daily.
      </p>
    </div>
  )
}

function EventRow({ event: e, now, onMark }: { event: ShownEvent; now: number; onMark: (mark: EventMark['mark'] | null) => void }) {
  const reset = e.section === 'endgame' && !e.link
  const time =
    e.status === 'upcoming'
      ? `Starts in ${formatTimeLeft(Date.parse(e.start) - now)}`
      : e.end
        ? `${reset ? 'Resets' : 'Ends'} in ${formatTimeLeft(Date.parse(e.end) - now)}`
        : 'Live, end not known'
  return (
    <li className={`event ${e.status}${e.lowPriority ? ' low' : ''}${e.mark ? ` ${e.mark}` : ''}`}>
      <div className="event-main">
        <span className="event-name">
          {e.link ? (
            <a href={e.link} target="_blank" rel="noreferrer">
              {e.name}
            </a>
          ) : (
            e.name
          )}
        </span>
        {e.lowPriority && <span className="tag">returning players</span>}
        {e.reward && <div className="event-reward">{e.reward}</div>}
      </div>
      <span className="event-time">{time}</span>
      <span className="event-dates" title={`${full(e.start)} to ${e.end ? full(e.end) : 'unknown'}`}>
        {day(e.start)} – {e.end ? day(e.end) : '?'}
      </span>
      <div className="event-actions">
        {e.mark ? (
          <button className="on" aria-pressed="true" onClick={() => onMark(null)} title="Click to undo">
            {e.mark === 'done' ? '✓ Done' : 'Ignored'}
          </button>
        ) : (
          <>
            {e.status !== 'upcoming' && (
              <button aria-pressed="false" onClick={() => onMark('done')} title={e.section === 'endgame' ? 'Done until the next reset' : undefined}>
                Done
              </button>
            )}
            <button aria-pressed="false" onClick={() => onMark('ignored')} title={e.section === 'endgame' ? 'Stays ignored after it resets' : undefined}>
              Ignore
            </button>
          </>
        )}
      </div>
    </li>
  )
}
