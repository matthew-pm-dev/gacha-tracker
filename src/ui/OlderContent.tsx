import { useEffect, useRef, useState } from 'react'
import { correctCount, type TaskCount, type TaskSeriesNow } from '../calc/events'
import type { TaskPlace } from '../games/events/types'
import { CountEditor } from './TaskBoxes'

interface Props {
  open: boolean
  series: TaskSeriesNow[]
  onClose: () => void
  onPlace: (name: string, place: TaskPlace) => void
}

/** A log of content that isn't current anymore but never expires, so whoever isn't up to date can put it on their list. */
export function OlderContent({ open, onClose, ...rest }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (open) dialog.current?.showModal()
    else dialog.current?.close()
  }, [open])
  return (
    <dialog ref={dialog} className="older-content" onClose={onClose}>
      {open && (
        <>
          <div className="form-head">
            <h2>Older content</h2>
            <button type="button" onClick={onClose} aria-label="Close">
              ✕
            </button>
          </div>
          <p className="hint">Not current anymore, but you can still play it. It's taken to be finished unless you track it.</p>
          <ul>
            {rest.series.map((s) => (
              <Entry key={s.name} series={s} onPlace={(place) => rest.onPlace(s.name, place)} />
            ))}
          </ul>
        </>
      )}
    </dialog>
  )
}

const month = (iso: string) => new Date(iso).toLocaleDateString('en-CA', { month: 'short', year: 'numeric' })

function Entry({ series, onPlace }: { series: TaskSeriesNow; onPlace: (place: TaskPlace) => void }) {
  const { name, parts, progress } = series
  const [draft, setDraft] = useState<TaskCount | null>(null)
  const tasks = parts.reduce((n, p) => n + p.tasks, 0)
  return (
    <li>
      <div>
        <span className="event-name">{name}</span>
        <div className="event-reward">
          From {month(parts[0].from)} · {parts.length > 1 ? `${parts.length} parts, ` : ''}
          {tasks} weekly tasks
        </div>
        {draft && <CountEditor series={series} count={draft} onChange={setDraft} />}
      </div>
      <div className="event-actions">
        {draft ? (
          <>
            <button type="button" onClick={() => setDraft(null)}>
              Cancel
            </button>
            <button
              type="button"
              className="primary"
              autoFocus
              onClick={() => {
                onPlace(correctCount(series, draft, false).place)
                setDraft(null)
              }}
            >
              Done
            </button>
          </>
        ) : progress ? (
          <span className="tag">
            On your list: {progress.part}, {progress.done}/{progress.tasks}
          </span>
        ) : (
          <button type="button" onClick={() => setDraft({ part: parts[0].name, done: 0 })} title="Say how far you are, and it goes on your weekly list">
            Track
          </button>
        )}
      </div>
    </li>
  )
}
