import { useCallback, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { GAMES } from '../games'
import { gamePath } from '../games/tabs'

// Going to the next or previous game by swiping, or with the arrow keys or A/D.

export type Direction = 1 | -1

/** The game after or before this one in the sidebar's order, going round at the ends. */
export function neighbour<T extends { id: string }>(games: T[], id: string, direction: Direction): T | undefined {
  const i = games.findIndex((g) => g.id === id)
  return i < 0 ? undefined : games[(i + direction + games.length) % games.length]
}

/** Which way a finger's movement (in pixels and milliseconds) goes, if it's a clear sideways swipe. Left means next. */
export function swipeDirection(dx: number, dy: number, ms: number): Direction | null {
  if (Math.abs(dx) < 70 || Math.abs(dx) < 2 * Math.abs(dy) || ms > 600) return null
  return dx < 0 ? 1 : -1
}

export function keyDirection(key: string): Direction | null {
  if (key === 'ArrowRight' || key.toLowerCase() === 'd') return 1
  if (key === 'ArrowLeft' || key.toLowerCase() === 'a') return -1
  return null
}

/** Swipes this close to the screen's sides belong to the phone (back gesture). */
const EDGE = 24

/** Something that uses sideways movement itself: a field, a form, a dialog, or a row or table that scrolls sideways. */
function usesSwipes(target: Element): boolean {
  if (target.closest('input, select, textarea, form, dialog')) return true
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    if (el.scrollWidth > el.clientWidth + 1 && /auto|scroll/.test(getComputedStyle(el).overflowX)) return true
  }
  return false
}

/** On a game's page, swiping or pressing a key goes to the next or previous game, on the same tab. Returns what does it, for buttons. */
export function useSwitchGames(gameId: string, tab: string | undefined) {
  const navigate = useNavigate()
  const go = useCallback(
    (direction: Direction | null) => {
      const game = direction && neighbour(GAMES, gameId, direction)
      if (game) void navigate(gamePath(game, tab), { state: { tab } })
    },
    [gameId, tab, navigate],
  )

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat || e.defaultPrevented) return
      if (e.target instanceof Element && e.target.closest('input, select, textarea, dialog')) return
      if (document.querySelector('dialog[open]')) return
      go(keyDirection(e.key))
    }

    let from: { x: number; y: number; at: number } | null = null
    function onStart(e: TouchEvent) {
      from = null
      const t = e.touches[0]
      const zoomed = (window.visualViewport?.scale ?? 1) > 1.05
      if (e.touches.length !== 1 || zoomed || t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) return
      if (!(e.target instanceof Element) || usesSwipes(e.target)) return
      from = { x: t.clientX, y: t.clientY, at: e.timeStamp }
    }
    function onEnd(e: TouchEvent) {
      const t = e.changedTouches[0]
      if (from && t) go(swipeDirection(t.clientX - from.x, t.clientY - from.y, e.timeStamp - from.at))
      from = null
    }
    const onCancel = () => (from = null)

    window.addEventListener('keydown', onKey)
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchend', onEnd, { passive: true })
    window.addEventListener('touchcancel', onCancel)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onCancel)
    }
  }, [go])

  return go
}
