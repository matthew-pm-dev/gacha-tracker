import { useState } from 'react'
import { keepSeparate, withCustom, type CustomEvent } from '../calc/customevents'
import { endsThisWeek } from '../calc/eventcards'
import { closes, eventSections, formatTimeLeft, isPinned, markEvent, phaseOf, pinKey, withPins, type MarkChoice, type ShownEvent } from '../calc/events'
import { getGameSetting, setGameSetting, updateCustomEvents, useGameSettings } from '../db/settings'
import type { EventsConfig, TaskProgress } from '../games/events/types'
import type { GameId } from '../games/types'
import { VERSIONS } from '../games/versions'
import { CustomEventForm } from './CustomEventForm'
import { useNow } from './hooks'
import { UndoBar } from './UndoBar'

const day = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })
const full = (iso: string) => new Date(iso).toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })

/** What's running and coming up in the game. Dates are saved in the app; the clock does the rest. */
export function EventsView({ gameId, cfg }: { gameId: GameId; cfg: EventsConfig }) {
  const now = useNow()
  const { eventMarks, eventPhases, customEvents, eventPins } = useGameSettings(gameId)
  const setMark = async (event: ShownEvent, mark: MarkChoice | null) =>
    setGameSetting(gameId, 'eventMarks', markEvent(await getGameSetting(gameId, 'eventMarks'), event, mark, Date.now()))
  const setPhase = async (event: ShownEvent, phase: number) =>
    setGameSetting(gameId, 'eventPhases', { ...(await getGameSetting(gameId, 'eventPhases')), [event.name]: { start: event.start, phase } })
  const ctx = { cfg, versions: VERSIONS[gameId] }
  const sections = eventSections(withCustom({ ...ctx, cfg: withPins(cfg, eventPins) }, customEvents, now), now, eventMarks).filter((s) => s.events.length)
  const [editing, setEditing] = useState<CustomEvent | 'new' | null>(null)
  const [deleted, setDeleted] = useState<CustomEvent | null>(null)
  const editingEnd = editing && editing !== 'new' ? sections.flatMap((s) => s.events).find((e) => e.custom?.id === editing.id)?.end : undefined
  /** Puts an entry in the list, in place of its earlier version. */
  const saveCustom = (event: CustomEvent) =>
    updateCustomEvents(gameId, (all) => (all.some((c) => c.id === event.id) ? all.map((c) => (c.id === event.id ? event : c)) : [...all, event]))
  const byId = (id: string | undefined) => customEvents.find((c) => c.id === id)
  const unmerge = (event: ShownEvent) => {
    const custom = byId(event.own?.id)
    if (custom) void saveCustom(keepSeparate(custom, event))
  }
  const togglePin = async (event: ShownEvent) => {
    const pinned = isPinned(event)
    const custom = byId(event.custom?.id ?? event.own?.id)
    // An entry has its own setting for this. Unpinned, one that's part of an event goes by that again.
    if (custom && (event.custom || pinned)) await saveCustom({ ...custom, overview: !pinned || (!!event.custom && !!custom.link && 'event') })
    if (event.custom) return
    const pins = await getGameSetting(gameId, 'eventPins')
    const key = pinKey(event)
    await setGameSetting(gameId, 'eventPins', pinned ? pins.filter((p) => p !== key) : [...pins, key])
  }
  const add = (
    <button type="button" onClick={() => setEditing('new')} title="Track something that isn't on the list">
      + Add your own
    </button>
  )
  return (
    <div className="events">
      {!sections.length && (
        <>
          <p className="hint">None announced right now.</p>
          {add}
        </>
      )}
      {sections.map((s, i) => (
        <section key={s.id}>
          {i ? (
            <h3>{s.name}</h3>
          ) : (
            <div className="section-head">
              <h3>{s.name}</h3>
              {add}
            </div>
          )}
          <ul className="event-list">
            {s.events.map((e) => (
              <EventRow key={e.custom?.id ?? `${e.name} ${e.start}${e.shopOnly ? ' shop' : ''}`} event={e} onEdit={() => setEditing(byId(e.custom?.id) ?? null)} onUnmerge={() => unmerge(e)} onPin={() => void togglePin(e)} now={now} onMark={(mark) => void setMark(e, mark)} phase={phaseOf(eventPhases, e)} onPhase={(p) => void setPhase(e, p)} />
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
      <CustomEventForm
        editing={editing}
        currentEnd={editingEnd}
        ctx={ctx}
        now={now}
        onClose={() => setEditing(null)}
        onSave={(event) => {
          void saveCustom(event)
          setEditing(null)
        }}
        onDelete={(event) => {
          void updateCustomEvents(gameId, (all) => all.filter((c) => c.id !== event.id))
          setDeleted(event)
          setEditing(null)
        }}
      />
      {deleted && (
        <UndoBar change={deleted} ms={8000} onClose={() => setDeleted(null)}>
          <span>
            Deleted: <b>{deleted.name}</b>
          </span>
          <button
            className="link"
            onClick={() => {
              void saveCustom(deleted)
              setDeleted(null)
            }}
          >
            Undo
          </button>
        </UndoBar>
      )}
    </div>
  )
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']

/** One box per task. Only this week's can be ticked, which is the same as the row's Done button. */
function TaskBoxes({ progress: { part, tasks, task, done: count }, done, onDone }: { progress: TaskProgress; done: boolean; onDone: (done: boolean) => void }) {
  return (
    <div className="event-phases" role="group" aria-label={`${part}: ${count} of ${tasks} done`}>
      {part}
      {Array.from({ length: tasks }, (_, i) => i + 1).map((n) => {
        const current = n === task
        const label = current ? (done ? `Task ${n} is done. Click to undo` : `Mark this week's task (${n}) done`) : n < task ? `Task ${n} is done` : `Task ${n} comes in a later week`
        return (
          <button key={n} type="button" className={n <= count ? 'past' : current ? 'on' : undefined} aria-pressed={n <= count} aria-label={label} title={label} disabled={!current} onClick={() => onDone(!done)}>
            {n}
          </button>
        )
      })}
    </div>
  )
}

interface RowProps {
  event: ShownEvent
  now: number
  onMark: (mark: MarkChoice | null) => void
  phase: number
  onPhase: (phase: number) => void
  /** For the user's own entries. */
  onEdit: () => void
  /** Takes the user's merged entry back out of this event. */
  onUnmerge: () => void
  onPin: () => void
}

function EventRow({ event: e, now, onMark, phase, onPhase, onEdit, onUnmerge, onPin }: RowProps) {
  const ignored = e.mark === 'ignored' || e.mark === 'always'
  const end = closes(e)
  /** The event is still listed by itself. */
  const besideEvent = !!e.shopOnly && !(e.end && Date.parse(e.end) <= now)
  const time = e.startUnknown
    ? 'Date not announced'
    : e.status === 'upcoming'
      ? `${e.round ? 'Opens' : 'Starts'} in ${formatTimeLeft(Date.parse(e.start) - now)}`
      : end
        ? `${e.shopOnly ? (e.shop!.name === 'Rewards' ? 'Rewards close' : 'Shop closes') : e.resets ? 'Resets' : e.stays ? 'Patch ends' : 'Ends'} in ${e.custom?.estimated ? 'about ' : ''}${formatTimeLeft(Date.parse(end) - now)}`
        : 'Live, end not known'
  return (
    <li className={`event ${e.status}${endsThisWeek({ status: e.status, end }, now) ? ' week' : ''}${e.section === 'endgame' ? ' endgame' : ''}${e.lowPriority ? ' low' : ''}${e.custom?.under ? ' under' : ''}${ignored ? ' ignored' : e.mark === 'done' ? ' done' : ''}`}>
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
        {e.custom && e.section !== 'custom' && <span className="tag">Custom</span>}
        {(e.reward || e.custom?.repeats) && <div className="event-reward">{[e.reward, e.custom?.repeats && `Repeats ${e.custom.repeats}`].filter(Boolean).join(' · ')}</div>}
        {e.own && !besideEvent && (
          <div className="event-reward">
            {e.own.note ? `Your note: ${e.own.note}` : 'Merged with your entry'}
            {' · '}
            <button type="button" className="link" onClick={onUnmerge} title="Makes your entry separate again">
              Unmerge
            </button>
          </div>
        )}
        {e.shop && (
          <div className="event-reward" title={`${e.shop.name} closes ${full(e.shop.end)}`}>
            {besideEvent ? 'Event done, ' : e.shopOnly ? 'Event over, ' : ''}
            {e.shop.name} open until {day(e.shop.end)}
          </div>
        )}
        {!!e.phases && !ignored && !e.shopOnly && (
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
        {e.progress && !ignored && <TaskBoxes progress={e.progress} done={e.mark === 'done'} onDone={(done) => onMark(done ? 'done' : null)} />}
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
              <button aria-pressed="false" onClick={() => onMark('done')} title={e.progress && e.progress.task === e.progress.tasks ? "Done with the last task. It's gone from the list after the reset." : e.resets ? 'Done until the next reset' : e.round ? 'Done until the next round' : e.shop && !e.shopOnly ? 'Done with the event. Its shop is then listed by itself, until you mark that done too.' : undefined}>
                Done
              </button>
            )}
            {!e.custom && (
              <button aria-pressed="false" onClick={() => onMark('ignored')} title="This time only. After this you can choose to always ignore it.">
                Ignore
              </button>
            )}
          </>
        )}
        {e.custom && <button onClick={onEdit}>Edit</button>}
        {/* The main story is always there anyway. */}
        {!ignored && !e.shopOnly && (e.section !== 'story' || e.custom) && (
          <button className="pin" aria-pressed={isPinned(e)} aria-label="Always show on the Overview" title={isPinned(e) ? 'Always on the Overview until done. Click to go back to the usual rules.' : 'Always show on the Overview until done, however full it is'} onClick={onPin}>
            <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
              <path d="M5.5 1.5h5l-.7 4.7 2.7 2.6v1.4h-9V8.8l2.7-2.6zM8 10.2v4.6" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" strokeLinecap="round" />
            </svg>
          </button>
        )}
      </div>
    </li>
  )
}
