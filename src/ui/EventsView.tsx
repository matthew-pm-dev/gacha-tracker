import { eventSections, formatTimeLeft, type ShownEvent } from '../calc/events'
import type { EventsConfig } from '../games/events/types'
import { useNow } from './hooks'

const day = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
const full = (iso: string) => new Date(iso).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })

/** What's running and coming up in the game. Dates are saved in the app; the clock does the rest. */
export function EventsView({ cfg }: { cfg: EventsConfig }) {
  const now = useNow()
  return (
    <div className="events">
      {eventSections(cfg, now).map((s) => (
        <section key={s.id}>
          <h3>{s.name}</h3>
          {s.events.length ? (
            <ul className="event-list">
              {s.events.map((e) => (
                <EventRow key={`${e.name} ${e.start}`} event={e} now={now} />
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

function EventRow({ event: e, now }: { event: ShownEvent; now: number }) {
  const reset = e.section === 'endgame' && !e.link
  const time =
    e.status === 'upcoming'
      ? `Starts in ${formatTimeLeft(Date.parse(e.start) - now)}`
      : e.end
        ? `${reset ? 'Resets' : 'Ends'} in ${formatTimeLeft(Date.parse(e.end) - now)}`
        : 'Live, end not known'
  return (
    <li className={`event ${e.status}${e.lowPriority ? ' low' : ''}`}>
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
    </li>
  )
}
