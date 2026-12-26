import { useCallback, useEffect, useLayoutEffect, useRef } from 'react'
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

/** What a finger that has moved this far (in pixels) is doing; null while it's too early to tell. */
export function movement(dx: number, dy: number): 'swipe' | 'scroll' | null {
  if (Math.hypot(dx, dy) < 10) return null
  return Math.abs(dx) > 2 * Math.abs(dy) ? 'swipe' : 'scroll'
}

/** Which way to go when a swipe is let go, if it was a quick flick or went a third of the page. Left means next. */
export function swipeDirection(dx: number, ms: number, width: number): Direction | null {
  if (Math.abs(dx) < (ms > 600 ? width / 3 : 70)) return null
  return dx < 0 ? 1 : -1
}

export function keyDirection(key: string): Direction | null {
  if (key === 'ArrowRight' || key.toLowerCase() === 'd') return 1
  if (key === 'ArrowLeft' || key.toLowerCase() === 'a') return -1
  return null
}

/** How long a slide takes: no time at all for people who turned animations off. */
const slideMs = (ms: number) => (window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : ms)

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

/**
 * On a game's page, swiping or pressing a key goes to the next or previous game, on the same tab. `go` does it
 * for buttons. `page` is the element that follows the finger; the next game then slides in from the other side.
 */
export function useSwitchGames(gameId: string, tab: string | undefined) {
  const navigate = useNavigate()
  const page = useRef<HTMLDivElement>(null)
  const busy = useRef(false)
  /** Set between the old game sliding out and the new one sliding in. */
  const arriving = useRef<Direction | null>(null)
  const go = useCallback(
    (direction: Direction | null) => {
      const game = direction && neighbour(GAMES, gameId, direction)
      if (game) void navigate(gamePath(game, tab), { state: { tab } })
    },
    [gameId, tab, navigate],
  )

  useLayoutEffect(() => {
    const el = page.current
    const direction = arriving.current
    if (!el || !direction) return
    arriving.current = null
    window.scrollTo(0, 0) // so the new game's name is in view
    el.style.transform = ''
    const width = el.parentElement?.clientWidth ?? window.innerWidth
    const anim = el.animate([{ transform: `translateX(${direction * width}px)` }, { transform: 'none' }], { duration: slideMs(220), easing: 'ease-out' })
    anim.onfinish = () => {
      el.parentElement?.classList.remove('swiping')
      busy.current = false
    }
  }, [gameId])

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || e.repeat || e.defaultPrevented) return
      if (e.target instanceof Element && e.target.closest('input, select, textarea, dialog')) return
      if (document.querySelector('dialog[open]')) return
      go(keyDirection(e.key))
    }

    let from: { x: number; y: number; at: number; sideways: boolean } | null = null
    const moveTo = (dx: number) => {
      const el = page.current
      if (!el) return
      el.style.transform = dx ? `translateX(${dx}px)` : ''
      el.parentElement?.classList.toggle('swiping', dx !== 0)
    }
    /** Slides the page from where the finger left it, then runs `done`. */
    const slide = (dx: number, to: number, done: () => void) => {
      const el = page.current
      if (!el) return done()
      busy.current = true
      const anim = el.animate([{ transform: `translateX(${dx}px)` }, { transform: `translateX(${to}px)` }], { duration: slideMs(150), easing: 'ease-out' })
      anim.onfinish = () => {
        moveTo(to)
        done()
      }
    }
    const back = (dx: number) => slide(dx, 0, () => (busy.current = false))

    function onStart(e: TouchEvent) {
      // A second finger: not a swipe after all.
      if (from?.sideways) back(e.touches[0].clientX - from.x)
      from = null
      const t = e.touches[0]
      const zoomed = (window.visualViewport?.scale ?? 1) > 1.05
      if (busy.current || e.touches.length !== 1 || zoomed || t.clientX < EDGE || t.clientX > window.innerWidth - EDGE) return
      if (!page.current || !neighbour(GAMES, gameId, 1)) return
      if (!(e.target instanceof Element) || !page.current.contains(e.target) || usesSwipes(e.target)) return
      from = { x: t.clientX, y: t.clientY, at: e.timeStamp, sideways: false }
    }
    function onMove(e: TouchEvent) {
      if (!from) return
      const dx = e.touches[0].clientX - from.x
      if (!from.sideways) {
        const way = movement(dx, e.touches[0].clientY - from.y)
        if (way === 'scroll') from = null
        if (way !== 'swipe' || !from) return
        from.sideways = true
      }
      if (e.cancelable) e.preventDefault() // no scrolling up and down meanwhile
      moveTo(dx)
    }
    function onEnd(e: TouchEvent) {
      const start = from
      from = null
      if (!start?.sideways) return
      const dx = e.changedTouches[0].clientX - start.x
      const width = page.current?.parentElement?.clientWidth ?? window.innerWidth
      const direction = swipeDirection(dx, e.timeStamp - start.at, width)
      if (!direction) return back(dx)
      slide(dx, -direction * width, () => {
        arriving.current = direction
        go(direction)
      })
    }
    function onCancel(e: TouchEvent) {
      if (from?.sideways) back((e.changedTouches[0]?.clientX ?? from.x) - from.x)
      from = null
    }

    window.addEventListener('keydown', onKey)
    window.addEventListener('touchstart', onStart, { passive: true })
    window.addEventListener('touchmove', onMove, { passive: false })
    window.addEventListener('touchend', onEnd, { passive: true })
    window.addEventListener('touchcancel', onCancel)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('touchstart', onStart)
      window.removeEventListener('touchmove', onMove)
      window.removeEventListener('touchend', onEnd)
      window.removeEventListener('touchcancel', onCancel)
    }
  }, [go, gameId])

  return { go, page }
}
