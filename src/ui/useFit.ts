import { useLayoutEffect, useRef } from 'react'

/** Left free below it, in pixels. */
const MARGIN = 8

/**
 * Makes a part of the page tighter until it ends above the bottom edge of the window, so nothing in it needs scrolling
 * to. It gets `data-fit`, from 0 (all the room it wants) to `steps`; what each step makes smaller is up to the CSS.
 * It takes the first step that fits, or the last one when none does.
 */
export function useFit<T extends HTMLElement>(steps: number) {
  const ref = useRef<T>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const page = el?.closest('main')
    if (!el || !page) return
    const fit = () => {
      for (let step = 0; step <= steps; step++) {
        el.dataset.fit = String(step)
        if (el.getBoundingClientRect().bottom + window.scrollY + MARGIN <= window.innerHeight) return
      }
    }
    fit()
    // The page is stretched to the window, so its size also tells when the window changes or the sharing bar comes and goes.
    const sizes = new ResizeObserver(fit)
    sizes.observe(el)
    sizes.observe(page)
    return () => sizes.disconnect()
  }, [steps])
  return ref
}
