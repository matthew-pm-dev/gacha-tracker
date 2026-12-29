import { useLayoutEffect, useRef } from 'react'
import { fitArt, type ArtFit } from '../calc/heldart'

/**
 * The game's art behind an Overview card (`gameCard` gives the card its class and picture). It holds still when the
 * card gets shorter, so ticking off an event doesn't make it jump. A new `sizing` fits it to the card again at once.
 */
export function CardArt({ sizing }: { sizing?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = ref.current!
    let last: ArtFit | null = null
    // Runs once straight away too, and always before the change is drawn.
    const watch = new ResizeObserver(() => {
      const { fit, ease } = fitArt(last, { width: el.offsetWidth, height: el.offsetHeight })
      if (fit === last) return
      last = fit
      el.classList.toggle('catching-up', ease)
      el.style.setProperty('--art-height', `${fit.height}px`)
    })
    watch.observe(el)
    return () => watch.disconnect()
  }, [sizing])
  return <div ref={ref} className="card-art" aria-hidden="true" />
}
