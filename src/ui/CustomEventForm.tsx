import { useEffect, useRef, useState, type FormEvent } from 'react'
import { flushSync } from 'react-dom'
import { likelyToReturn, listedEvents, livePatch, parseTimeLeft, type CustomContext, type CustomEvent, type EventLink, type Repeat } from '../calc/customevents'
import { formatTimeLeft } from '../calc/events'
import type { EventSection } from '../games/events/types'
import { toISODate } from '../lib/dates'
import { newId } from '../lib/id'

interface Props {
  /** The entry to change, 'new' for another one, or null while closed. */
  editing: CustomEvent | 'new' | null
  /** When the entry's running round ends. */
  currentEnd?: string
  ctx: CustomContext
  now: number
  onClose: () => void
  onSave: (event: CustomEvent) => void
  onDelete: (event: CustomEvent) => void
}

/** Adds or changes one of the user's own entries on the Events tab. */
export function CustomEventForm({ editing, onClose, ...rest }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (editing) dialog.current?.showModal()
    else dialog.current?.close()
  }, [editing])
  return (
    // The browser reports a close a moment later, when the form can be open again.
    <dialog ref={dialog} onClose={() => !dialog.current?.open && onClose()} onCancel={onClose}>
      {editing && <Body key={editing === 'new' ? 'new' : editing.id} existing={editing === 'new' ? undefined : editing} onClose={onClose} {...rest} />}
    </dialog>
  )
}

const MINUTE = 60_000
/** The choice at the end of the event list that adds the rest. */
const MORE = 'more'
const PRESETS = [1, 7, 14]

/** What a date and time field takes, in the user's time. */
const toField = (iso: string | null | undefined) => {
  if (!iso) return ''
  const d = new Date(iso)
  return `${toISODate(d)}T${d.toTimeString().slice(0, 5)}`
}
const spoken = (iso: string) => new Date(iso).toLocaleString('en-CA', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

type Choice = 'once' | `${number}` | 'days' | 'month' | 'patch' | 'event'
const choiceOf = (r: Repeat | undefined): Choice => (!r ? 'once' : r.kind === 'days' && PRESETS.includes(r.days) ? `${r.days}` : r.kind)

function Body({ existing, currentEnd, ctx, now, onClose, onSave, onDelete }: Omit<Props, 'editing'> & { existing?: CustomEvent }) {
  const { cfg } = ctx
  const old = existing?.repeat
  const [name, setName] = useState(existing?.name ?? '')
  const [note, setNote] = useState(existing?.note ?? '')
  const [section, setSection] = useState(existing?.section ?? '')
  const [overview, setOverview] = useState<CustomEvent['overview']>(existing?.overview ?? true)
  const [choice, setChoice] = useState<Choice>(choiceOf(old))
  const [days, setDays] = useState(old?.kind === 'days' ? String(old.days) : '')
  const [end, setEnd] = useState((existing?.end && currentEnd) || null)
  const [left, setLeft] = useState(end ? formatTimeLeft(Date.parse(end) - now) : '')
  /** Untouched, an entry keeps its end to the second. */
  const [endChanged, setEndChanged] = useState(false)
  const [withPatch, setWithPatch] = useState(!!existing?.untilPatch)
  const [error, setError] = useState('')

  // The events an entry can belong to. The one it has now stays in the list, even between runs.
  const hosts = new Map<string, { link: EventLink; returns: boolean }>()
  const hostKey = (h: { section: EventSection; name: string; series?: string }) => `${h.section} ${h.series ?? h.name}`
  if (existing?.link) hosts.set(hostKey(existing.link), { link: existing.link, returns: true })
  for (const e of listedEvents(cfg, now)) {
    if (e.shopOnly || hosts.has(hostKey(e))) continue
    hosts.set(hostKey(e), { link: { section: e.section, name: e.name, ...(e.series && { series: e.series }), start: e.start, ...(e.end && { end: e.end }) }, returns: likelyToReturn(e) })
  }
  const [host, setHost] = useState(existing?.link ? hostKey(existing.link) : '')
  const link = hosts.get(host)?.link
  /** For something that comes back with an event, the ones that probably won't are a click away. */
  const [showAll, setShowAll] = useState(false)
  const hostSelect = useRef<HTMLSelectElement>(null)
  const short = choice === 'event' && !showAll
  const offered = [...hosts].filter(([key, h]) => !short || h.returns || key === host)

  const patch = livePatch(ctx, now)
  const untilPatch = choice === 'once' && withPatch && !!patch
  const timed = choice !== 'patch' && choice !== 'event' && !untilPatch
  /** One-time entries can just end with their event. */
  const endsWithEvent = timed && choice === 'once' && !!link && !left.trim() && !end

  function pickHost(key: string) {
    if (key === MORE) {
      flushSync(() => setShowAll(true))
      // Open again with everything in it. Browsers without this need another click.
      try {
        hostSelect.current?.showPicker()
      } catch {
        hostSelect.current?.focus()
      }
      return
    }
    setHost(key)
    // Follows its event until the user says otherwise.
    if (key && !host) setOverview('event')
    if (!key && overview === 'event') setOverview(true)
  }

  function typeLeft(text: string) {
    setLeft(text)
    setEndChanged(true)
    const ms = parseTimeLeft(text)
    const at = ms ? new Date(Math.floor((Date.now() + ms) / MINUTE) * MINUTE) : null
    setEnd(at && at.getFullYear() < 10_000 ? at.toISOString() : null)
  }
  function pickEnd(value: string) {
    const at = value ? new Date(value) : null
    setEndChanged(true)
    setEnd(at?.toISOString() ?? null)
    setLeft(at && at.getTime() > Date.now() ? formatTimeLeft(at.getTime() - Date.now()) : '')
  }

  function repeatChosen(): Repeat | undefined | null {
    if (choice === 'once') return undefined
    if (choice === 'month' || choice === 'patch') return { kind: choice }
    if (choice === 'event') return link ? { kind: 'event' } : null
    const n = Number(choice === 'days' ? days : choice)
    return Number.isInteger(n) && n >= 1 && n <= 3650 ? { kind: 'days', days: n } : null
  }

  function save(e: FormEvent) {
    e.preventDefault()
    const repeat = repeatChosen()
    if (!name.trim()) return setError('Give it a name.')
    if (repeat === null) return setError(choice === 'event' ? 'Pick the event it comes back with.' : 'Say how many days there are between repeats, as a whole number.')
    if (timed && !end && !endsWithEvent) return setError('Say how much time is left, like "12d 4h", or pick when it ends.')
    if (timed && end && Date.parse(end) <= Date.now()) return setError('That end has already passed.')
    onSave({
      ...existing,
      id: existing?.id ?? newId(),
      name: name.trim(),
      note: note.trim() || undefined,
      link,
      section: link?.section ?? ((section as EventSection) || undefined),
      overview,
      // A minute ago: the page's clock is up to half a minute behind, and this shouldn't be "upcoming" until it ticks.
      start: existing?.start ?? new Date(Date.now() - MINUTE).toISOString(),
      untilPatch: untilPatch ? patch.version : undefined,
      end: untilPatch ? patch.end : !timed || !end ? undefined : endChanged || !existing?.end || existing.untilPatch ? end : existing.end,
      repeat,
    })
  }

  const patchDay = patch?.end && `${patch.estimated ? 'around ' : ''}${new Date(patch.end).toLocaleDateString('en-CA', { month: 'short', day: 'numeric' })}${patch.estimated ? ' (not announced yet)' : ''}`
  const summary = untilPatch
    ? `Ends with ${patch.version}${link ? ' or with the event, whichever is first' : ''}. ${patchDay ? `The patch ends ${patchDay}.` : "The patch's end isn't known yet."}`
    : !timed
    ? choice === 'event'
      ? link && !hosts.get(host)!.returns
        ? 'Comes back only if an event with this exact name does.'
        : 'Starts, ends and comes back together with that event, and gets its own Done.'
      : patchDay
        ? `Starts over with every new patch, next ${patchDay}.`
        : "Starts over with every new patch. The next one's date isn't known yet."
    : endsWithEvent
      ? `Ends with the event${link.end ? `, ${spoken(link.end)}` : ''}, unless you set a time.`
      : end && link?.end && choice === 'once' && Date.parse(end) >= Date.parse(link.end)
      ? `Ends with the event, ${spoken(link.end)}.`
      : end
      ? `${choice === 'once' ? 'Ends' : 'Starts over'} ${spoken(end)}, your time.`
      : left.trim()
        ? 'Type the time left like "12d 4h", "5h 30m" or "3" for days.'
        : 'Type the time left as the game shows it, or pick when it ends.'

  return (
    <form className="purchase-form" onSubmit={save} noValidate>
      <div className="form-head">
        <h2>{existing ? 'Edit your entry' : 'Track something else'}</h2>
        <button type="button" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      <label>
        Name
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} autoFocus />
      </label>
      <label>
        Subtitle (optional)
        <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={200} placeholder="Rewards, a reminder…" />
      </label>
      <div className="row event-times">
        <label>
          Repeats
          <select value={choice} onChange={(e) => setChoice(e.target.value as Choice)}>
            <option value="once">No, only once</option>
            <option value="1">Every day</option>
            <option value="7">Every week</option>
            <option value="14">Every 2 weeks</option>
            <option value="days">Every … days</option>
            <option value="month">Every month</option>
            {patch && <option value="patch">Every new patch</option>}
            <option value="event">When an event does</option>
          </select>
        </label>
        {choice === 'days' && (
          <label className="narrow">
            Days
            <input type="number" min={1} max={3650} value={days} onChange={(e) => setDays(e.target.value)} />
          </label>
        )}
        {(timed || untilPatch) && (
          <>
            {/* With the patch, they stay and show its end, so the checkbox doesn't move when it's ticked. */}
            <label>
              Time left
              <input value={!untilPatch ? left : patch.end ? formatTimeLeft(Date.parse(patch.end) - now) : ''} disabled={untilPatch} onChange={(e) => typeLeft(e.target.value)} placeholder={untilPatch ? 'Not known yet' : '12d 4h'} />
            </label>
            <div className="ends-on">
              <label>
                or ends on
                <input type="datetime-local" value={toField(untilPatch ? patch.end : end)} disabled={untilPatch} onChange={(e) => pickEnd(e.target.value)} />
              </label>
              {choice === 'once' && patch && (
                <label className="check">
                  <input type="checkbox" checked={withPatch} onChange={(e) => setWithPatch(e.target.checked)} />
                  Ends with the patch
                </label>
              )}
            </div>
          </>
        )}
      </div>
      <label>
        {choice === 'event' ? 'Event' : 'Part of an event (optional)'}
        <select ref={hostSelect} value={host} onChange={(e) => pickHost(e.target.value)}>
          <option value="">{choice === 'event' ? 'Pick one' : 'No'}</option>
          {cfg.sections.map((s) => {
            const inside = offered.filter(([, h]) => h.link.section === s.id)
            return (
              inside.length > 0 && (
                <optgroup key={s.id} label={s.name}>
                  {inside.map(([key, h]) => (
                    <option key={key} value={key}>
                      {h.link.name}
                    </option>
                  ))}
                </optgroup>
              )
            )
          })}
          {short && offered.length < hosts.size && <option value={MORE}>Show other events…</option>}
        </select>
      </label>
      <p className="muted small event-summary">{summary}</p>
      <label>
        Category
        <select value={link?.section ?? section} disabled={!!link} title={link && 'Always the same as its event'} onChange={(e) => setSection(e.target.value)}>
          <option value="">None (goes under Custom)</option>
          {cfg.sections.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </label>
      {link ? (
        <label>
          On the Overview
          <select value={String(overview)} onChange={(e) => setOverview(e.target.value === 'event' ? 'event' : e.target.value === 'true')}>
            <option value="event">Same rules as its event</option>
            <option value="true">Always</option>
            <option value="false">Never</option>
          </select>
        </label>
      ) : (
        <label className="check">
          <input type="checkbox" checked={overview === true} onChange={(e) => setOverview(e.target.checked)} />
          Show on the Overview
        </label>
      )}
      {error && (
        <p className="error small" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button className="primary">{existing ? 'Save' : 'Add'}</button>
        <button type="button" onClick={onClose}>
          Cancel
        </button>
        <span className="spacer" />
        {existing && (
          <button type="button" className="link subtle" onClick={() => onDelete(existing)}>
            Delete
          </button>
        )}
      </div>
    </form>
  )
}
