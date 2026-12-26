import { closes, eventSections, formatTimeLeft, markEvent, phaseOf, type MarkChoice, type ShownEvent } from '../calc/events'
import { getGameSetting, setGameSetting, useGameSettings } from '../db/settings'
import type { EventsConfig } from '../games/events/types'
import type { GameId } from '../games/types'
import { useNow } from './hooks'

const day = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
const full = (iso: string) => new Date(iso).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })

/** What's running and coming up in the game. Dates are saved in the app; the clock does the rest. */
export function EventsView({ gameId, cfg }: { gameId: GameId; cfg: EventsConfig }) {
  const now = useNow()
  const { eventMarks, eventPhases } = useGameSettings(gameId)
  const setMark = async (event: ShownEvent, mark: MarkChoice | null) =>
    setGameSetting(gameId, 'eventMarks', markEvent(await getGameSetting(gameId, 'eventMarks'), event, mark, Date.now()))
  const setPhase = async (event: ShownEvent, phase: number) =>
    setGameSetting(gameId, 'eventPhases', { ...(await getGameSetting(gameId, 'eventPhases')), [event.name]: { start: event.start, phase } })
  const sections = eventSections(cfg, now, eventMarks).filter((s) => s.events.length)
  return (
    <div className="events">
      {!sections.length && <p className="hint">None announced right now.</p>}
      {sections.map((s) => (
        <section key={s.id}>
          <h3>{s.name}</h3>
          <ul className="event-list">
            {s.events.map((e) => (
              <EventRow key={`${e.name} ${e.start}`} event={e} now={now} onMark={(mark) => void setMark(e, mark)} onNotDone={() => void setMark({ ...e, shopOnly: false }, null)} phase={phaseOf(eventPhases, e)} onPhase={(p) => void setPhase(e, p)} />
            ))}
          </ul>
        </section>
      ))}
      <p className="hint">
        {cfg.server ?? 'America server'}, shown in your time. Dates from the{' '}
        <a href={cfg.source.url} target="_blank" rel="noreferrer">
          {cfg.source.name}
        </a>{' '}
        and {cfg.source.also ?? 'in-game notices'}, checked daily.
      </p>
    </div>
  )
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']

interface RowProps {
  event: ShownEvent
  now: number
  onMark: (mark: MarkChoice | null) => void
  /** Undoes being done with an event whose shop has taken its place. */
  onNotDone: () => void
  phase: number
  onPhase: (phase: number) => void
}

function EventRow({ event: e, now, onMark, onNotDone, phase, onPhase }: RowProps) {
  const ignored = e.mark === 'ignored' || e.mark === 'always'
  const end = closes(e)
  const time = e.startUnknown
    ? 'Date not announced'
    : e.status === 'upcoming'
      ? `${e.round ? 'Opens' : 'Starts'} in ${formatTimeLeft(Date.parse(e.start) - now)}`
      : end
        ? `${e.shopOnly ? (e.shop!.name === 'Rewards' ? 'Rewards close' : 'Shop closes') : e.resets ? 'Resets' : 'Ends'} in ${formatTimeLeft(Date.parse(end) - now)}`
        : 'Live, end not known'
  return (
    <li className={`event ${e.status}${e.section === 'endgame' ? ' endgame' : ''}${e.lowPriority ? ' low' : ''}${ignored ? ' ignored' : e.mark === 'done' ? ' done' : ''}`}>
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
        {e.tag && <span className="tag">{e.tag}</span>}
        {e.lowPriority && <span className="tag">returning players</span>}
        {e.reward && <div className="event-reward">{e.reward}</div>}
        {e.shop && (
          <div className="event-reward" title={`${e.shop.name} closes ${full(e.shop.end)}`}>
            {e.doneEarly ? 'Event done, ' : e.shopOnly ? 'Event over, ' : ''}
            {e.shop.name} open until {day(e.shop.end)}
            {e.doneEarly && (
              <>
                {' · '}
                <button type="button" className="link" onClick={onNotDone}>
                  Event not done
                </button>
              </>
            )}
          </div>
        )}
        {!!e.phases && !ignored && (
          <div className="event-phases" role="group" aria-label="Phase you're on">
            Phase
            {ROMAN.slice(0, e.phases).map((numeral, i) => {
              const done = e.mark === 'done' || i + 1 < phase
              const current = !done && i + 1 === phase
              return (
                <button key={numeral} className={done ? 'past' : current ? 'on' : undefined} aria-pressed={current} onClick={() => onPhase(i + 1)} disabled={e.mark === 'done'} title={`I'm on phase ${numeral}`}>
                  {numeral}
                </button>
              )
            })}
          </div>
        )}
      </div>
      <span className="event-time">{time}</span>
      <span className="event-dates" title={e.startUnknown ? undefined : `${full(e.start)} to ${e.end ? full(e.end) : 'unknown'}`}>
        {e.startUnknown ? 'Coming this patch' : `${day(e.start)} – ${e.end ? day(e.end) : '?'}`}
      </span>
      <div className="event-actions">
        {e.mark ? (
          <>
            {e.mark === 'ignored' && (
              <button aria-pressed="false" onClick={() => onMark('always')} title={`Ignore ${e.series ?? e.name} from now on, every time it comes back or resets`}>
                Always
              </button>
            )}
            <button className="on" aria-pressed="true" onClick={() => onMark(null)} title="Click to undo">
              {e.mark === 'done' ? '✓ Done' : e.mark === 'always' ? 'Always ignored' : 'Ignored'}
            </button>
          </>
        ) : (
          <>
            {e.status !== 'upcoming' && (
              <button aria-pressed="false" onClick={() => onMark('done')} title={e.resets ? 'Done until the next reset' : e.round ? 'Done until the next round' : e.shop && !e.shopOnly ? 'Done with the event. Its shop stays listed until you mark that done too.' : undefined}>
                Done
              </button>
            )}
            <button aria-pressed="false" onClick={() => onMark('ignored')} title="This time only. After this you can choose to always ignore it.">
              Ignore
            </button>
          </>
        )}
      </div>
    </li>
  )
}
