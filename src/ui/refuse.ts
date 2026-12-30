import { setNotice } from './notices'

/** Shows that a click arrived but isn't possible now: a short shake, and why. Without motion for who asked for that, it dims for a moment instead. */
export function refuse(el: HTMLElement, why: string) {
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  // Again from the start, not on top of the last one.
  for (const a of el.getAnimations()) if (a.id === 'refuse') a.cancel()
  const steps = still ? { opacity: [1, 0.5, 1] } : { transform: [0, -6, 5, -4, 2, 0].map((x) => `translateX(${x}px)`) }
  el.animate(steps, { id: 'refuse', duration: 320, easing: 'ease-out' })
  setNotice(why)
}
