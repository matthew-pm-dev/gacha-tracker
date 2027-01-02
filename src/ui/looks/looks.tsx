import { useLayoutEffect } from 'react'
import type { GearConfig } from '../../games/gear/types'

type Look = NonNullable<GearConfig['look']>
const STYLES: Record<Look, () => Promise<unknown>> = { genshin: () => import('./genshin.css') }

/** Loads a look's styles, before the page shows. If that fails, the tab still works, in the app's usual look. */
export const loadLook = (look?: Look) => (look ? STYLES[look]().catch(() => undefined) : Promise.resolve(undefined))

/** Gives the page a game's look for as long as this is on it. `element`: of the character whose page is open, for the light. */
export function PageLook({ look, element }: { look?: Look; element?: string }) {
  useLayoutEffect(() => {
    if (!look) return
    const root = document.documentElement
    root.dataset.look = look
    return () => void delete root.dataset.look
  }, [look])
  useLayoutEffect(() => {
    if (!look || !element) return
    const { style } = document.documentElement
    style.setProperty('--look-el', `var(--el-${element.toLowerCase()})`)
    return () => void style.removeProperty('--look-el')
  }, [look, element])
  return null
}
