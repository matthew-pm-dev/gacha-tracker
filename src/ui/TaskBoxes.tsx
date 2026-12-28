import { openTasks, type TaskCount, type TaskSeriesNow } from '../calc/events'
import type { TaskProgress } from '../games/events/types'

const numbers = (n: number) => Array.from({ length: n }, (_, i) => i + 1)

/** One box per task. Only this week's can be ticked, which is the same as the row's Done button. */
export function TaskBoxes({ progress: { part, tasks, task, done: count, assumed, guess }, done, onDone }: { progress: TaskProgress; done: boolean; onDone: (done: boolean) => void }) {
  const note = [assumed && "Assumes you're up to date", guess && "the number of tasks isn't confirmed yet"].filter(Boolean).join('; ')
  return (
    <>
      <div className="event-phases" role="group" aria-label={`${part}: ${count} of ${tasks} done`}>
        {part}
        {numbers(tasks).map((n) => {
          const current = n === task
          const label = current ? (done ? `Task ${n} is done. Click to undo` : `Mark this week's task (${n}) done`) : n < task ? `Task ${n} is done` : `Task ${n} comes in a later week`
          return (
            <button key={n} type="button" className={n <= count ? 'past' : current ? 'on' : undefined} aria-pressed={n <= count} aria-label={label} title={label} disabled={!current} onClick={() => onDone(!done)}>
              {n}
            </button>
          )
        })}
      </div>
      {note && <div className="event-reward">{note[0].toUpperCase() + note.slice(1)}</div>}
    </>
  )
}

/** The same boxes while the user corrects them: any part, and any task that has opened. */
export function CountEditor({ series: { parts, week }, count, onChange }: { series: TaskSeriesNow; count: TaskCount; onChange: (count: TaskCount) => void }) {
  const part = parts.find((p) => p.name === count.part)!
  const open = openTasks(part, Date.parse(week))
  return (
    <div className="event-phases" role="group" aria-label="Your progress">
      {parts.length > 1 ? (
        <select value={part.name} aria-label="Part" onChange={(e) => onChange({ part: e.target.value, done: 0 })}>
          {parts.map((p) => (
            <option key={p.name}>{p.name}</option>
          ))}
        </select>
      ) : (
        part.name
      )}
      {numbers(part.tasks).map((n) => {
        const done = n <= count.done
        return (
          <button
            key={n}
            type="button"
            className={done ? 'past' : undefined}
            aria-pressed={done}
            aria-label={`Task ${n}`}
            title={n > open ? "Hasn't opened yet" : n === count.done ? `Not done with ${n}` : `Done up to ${n}`}
            disabled={n > open}
            onClick={() => onChange({ part: part.name, done: n === count.done ? n - 1 : n })}
          >
            {n}
          </button>
        )
      })}
    </div>
  )
}
