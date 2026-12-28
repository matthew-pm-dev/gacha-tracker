import type { CSSProperties } from 'react'

/** Class and style that put a banner's art behind an element (`.art` in index.css); without art, it stays plain. */
export function withArt(className: string, art: string | undefined, weaponArt = false): { className: string; style?: CSSProperties } {
  if (!art) return { className }
  return { className: `${className} art${weaponArt ? ' weapon-art' : ''}`, style: { '--art': `url("${art}")` } as CSSProperties }
}
