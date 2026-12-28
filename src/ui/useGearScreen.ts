import { useCallback, useEffect, useRef, useState } from 'react'
import type { GearConfig } from '../games/gear/types'
import { prepareOcr } from '../lib/ocr'
import { allowSounds, closeSounds } from '../lib/sounds'
import { GearReader, type GearJob, type GearState, type SeenPiece } from './gearReader'
import { setNotice } from './notices'

interface Listener {
  onState?: (s: GearState) => void
  onDetails: (p: SeenPiece) => void
}

/** The shared game window. It stays shared from one build to the next, until the player leaves the tab. */
export function useGearScreen(cfg: GearConfig) {
  const [state, setState] = useState<GearState>({ kind: 'idle' })
  const [sharing, setSharing] = useState(false)
  const reader = useRef<GearReader | null>(null)
  const listener = useRef<Listener | null>(null)

  useEffect(prepareOcr, [])
  useEffect(() => {
    const r = new GearReader(
      cfg,
      (s) => {
        setState(s)
        if (s.kind === 'idle' || s.kind === 'error') setSharing(r.sharing)
        listener.current?.onState?.(s)
      },
      (p) => listener.current?.onDetails(p),
    )
    reader.current = r
    return () => {
      if (r.close()) setNotice('Screen sharing stopped, because you left the Loadouts tab.')
    }
  }, [cfg])

  useEffect(() => {
    if (sharing) return closeSounds
  }, [sharing])

  /** Call it from a click: browsers only ask which window to share after one. */
  const share = useCallback(async () => {
    allowSounds()
    const started = (await reader.current?.start()) ?? false
    setSharing(started)
    if (!started && !reader.current?.sharing) closeSounds()
  }, [])
  const stop = useCallback(() => {
    reader.current?.stop()
    setSharing(false)
    setState({ kind: 'idle' })
  }, [])
  /** Gives the reader something to do. Returns what ends it. */
  const work = useCallback((job: GearJob, l: Listener) => {
    listener.current = l
    reader.current?.do(job)
    return () => {
      listener.current = null
      reader.current?.do({ kind: 'off' })
    }
  }, [])
  /** The panel as it was last seen, as a file. The account number in the corner isn't on it. */
  const savePicture = useCallback(() => {
    const picture = reader.current?.lastSeen?.picture
    if (!picture) return
    const canvas = document.createElement('canvas')
    canvas.width = picture.width
    canvas.height = picture.height
    canvas.getContext('2d')!.putImageData(picture, 0, 0)
    canvas.toBlob((blob) => {
      if (!blob) return
      const link = document.createElement('a')
      link.href = URL.createObjectURL(blob)
      link.download = 'artifact.png'
      link.click()
      URL.revokeObjectURL(link.href)
    })
  }, [])
  return { state, sharing, share, stop, work, savePicture }
}

export type GearScreen = ReturnType<typeof useGearScreen>
