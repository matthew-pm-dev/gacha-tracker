import { useRef } from 'react'

export interface Picking {
  has: (id: string) => boolean
  change: (ids: string[], to: boolean) => void
  click: (id: string, shift: boolean) => void
}

/** Selecting rows of a list by clicking them. `order`: all that are shown, as they're shown. */
export function usePicking(order: string[], picked: string[], onPick: (ids: string[]) => void): Picking {
  const last = useRef<string | null>(null)
  const on = new Set(picked)
  const change = (ids: string[], to: boolean) => onPick(order.filter((id) => (ids.includes(id) ? to : on.has(id))))
  return {
    has: (id) => on.has(id),
    change,
    // Shift+click: everything from the last one clicked, as in other lists. Not explained in the app.
    click: (id, shift) => {
      const [a, b] = [order.indexOf(last.current ?? ''), order.indexOf(id)]
      change(shift && a >= 0 ? order.slice(Math.min(a, b), Math.max(a, b) + 1) : [id], !on.has(id))
      last.current = id
    },
  }
}
