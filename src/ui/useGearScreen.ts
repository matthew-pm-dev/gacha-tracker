import { useCallback, useEffect, useRef, useState } from 'react'
import { setGameSetting, useGameSettings, useGlobalSetting } from '../db/settings'
import { gearPanels } from '../games/gear/panels'
import type { GearConfig } from '../games/gear/types'
import type { GameId } from '../games/types'
import { canFloat, FloatingWindow } from '../lib/floating'
import { prepareOcr } from '../lib/ocr'
import { allowSounds, closeSounds } from '../lib/sounds'
import { GearReader, type GearJob, type GearState, type SeenPiece } from './gearReader'

interface Listener {
  onState?: (s: GearState) => void
  onDetails: (p: SeenPiece) => void
}

/** Always the same, or the browser forgets where the player put it. */
const OVERLAY_SIZE = { width: 720, height: 320 }

/** The shared game window. It stays shared from one build to the next, until the player leaves the tab. */
export function useGearScreen(gameId: GameId, cfg: GearConfig) {
  const [state, setState] = useState<GearState>({ kind: 'idle' })
  const [sharing, setSharing] = useState(false)
  const reader = useRef<GearReader | null>(null)
  const listener = useRef<Listener | null>(null)

  // The small window on top of the game, which also stays from one build to the next.
  const [floating, setFloating] = useState<HTMLElement | null>(null)
  /** It should be there but isn't: the player closed it, or the browser didn't open it. */
  const [overlayGone, setOverlayGone] = useState(false)
  const [floater] = useState(
    () =>
      new FloatingWindow((box, byUser) => {
        setFloating(box)
        setOverlayGone(!!byUser)
      }),
  )
  useEffect(() => () => floater.close(), [floater])
  const settings = useGameSettings(gameId)
  const useOverlay = settings.useOverlay && canFloat()
  const { customSets } = settings
  const advanced = useGlobalSetting('advanced')
  /** Call it from a click, or right after the player picked what to share. */
  const openOverlay = useCallback(async () => {
    setOverlayGone(false)
    // After picking, the browser's permission can come a moment later than the picture.
    for (const wait of [0, 100, 400]) {
      if (wait) await new Promise((done) => setTimeout(done, wait))
      if (!reader.current?.sharing || (await floater.open(OVERLAY_SIZE))) return
    }
    setOverlayGone(true)
  }, [floater])
  const setUseOverlay = useCallback(
    (on: boolean) => {
      void setGameSetting(gameId, 'useOverlay', on)
      if (!on) floater.close()
      else if (reader.current?.sharing) void openOverlay()
    },
    [gameId, floater, openOverlay],
  )

  useEffect(prepareOcr, [])
  useEffect(() => {
    const r = new GearReader(
      cfg,
      gearPanels[gameId]!,
      (s) => {
        setState(s)
        if (s.kind === 'idle' || s.kind === 'error') setSharing(r.sharing)
        listener.current?.onState?.(s)
      },
      (p) => listener.current?.onDetails(p),
    )
    reader.current = r
    return () => r.close('because you left the Loadouts tab')
  }, [gameId, cfg])
  useEffect(() => reader.current?.setCustom(advanced ? customSets : []), [cfg, customSets, advanced])

  useEffect(() => {
    if (!sharing) return
    return () => {
      closeSounds()
      floater.close()
    }
  }, [sharing, floater])

  /** Call it from a click: browsers only ask which window to share after one. */
  const share = useCallback(async () => {
    allowSounds()
    const started = (await reader.current?.start(() => useOverlay && void openOverlay())) ?? false
    setSharing(started)
    if (started || reader.current?.sharing) return
    closeSounds()
    floater.close()
  }, [useOverlay, openOverlay, floater])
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
      link.download = `${cfg.words.piece}.png`
      link.click()
      URL.revokeObjectURL(link.href)
    })
  }, [cfg])
  return { state, sharing, share, stop, work, savePicture, floating, useOverlay, setUseOverlay, openOverlay, overlayGone }
}

export type GearScreen = ReturnType<typeof useGearScreen>
