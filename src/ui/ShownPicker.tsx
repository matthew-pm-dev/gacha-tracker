import type { ReactNode } from 'react'
import { pickShown, shownIds } from '../calc/shown'
import { TabBar } from './TabBar'

interface Props<T extends string> {
  choices: { id: T; name: string; count: number }[]
  /** What's shown: see calc/shown.ts. */
  saved: readonly string[]
  /** Multi-select is on. */
  several: boolean
  onPick: (ids: T[], several: boolean) => void
}

/**
 * A row of buttons for what's listed: the lit ones are shown (with All, every one of them is lit).
 * A click shows only that one; with multi-select on, it switches it on or off instead. All turns
 * multi-select on, as it's more than one.
 */
export function ShownPicker<T extends string>({ choices, saved, several, onPick }: Props<T>) {
  const all = choices.map((c) => c.id)
  const shown = shownIds(all, saved)
  const every = shown.length === all.length
  return (
    <div className="shown-picker">
      <TabBar current="" className="seg banner-tabs" role="group" aria-label="Shown">
        <button aria-pressed={every} className={every ? 'active' : ''} onClick={() => onPick([], true)}>
          <SameWidth>All</SameWidth>
        </button>
        {choices.map((c) => {
          const on = shown.includes(c.id)
          return (
            // Ctrl+click (Cmd on a Mac) adds or removes one without the toggle: a shortcut, on purpose not mentioned on the page.
            <button key={c.id} aria-pressed={on} className={on ? 'active' : ''} onClick={(e) => onPick(pickShown(all, saved, c.id, several || e.ctrlKey || e.metaKey), several)}>
              <SameWidth>
                {c.name}
                <span className="muted small"> {c.count}</span>
              </SameWidth>
            </button>
          )
        })}
      </TabBar>
      <button type="button" role="switch" aria-checked={several} className="switch" onClick={() => onPick(every ? [] : shown, !several)}>
        <span className="track" aria-hidden="true" />
        Multi-select
      </button>
    </div>
  )
}

/** Text that takes the room it needs in bold, bold or not: an invisible bold copy lies under it. */
function SameWidth({ children }: { children: ReactNode }) {
  return (
    <span className="same-width">
      <span>{children}</span>
      <span className="bold-copy" aria-hidden="true">
        {children}
      </span>
    </span>
  )
}
