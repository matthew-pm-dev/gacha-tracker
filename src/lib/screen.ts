// Looking at another window, through the browser's screen sharing. Nothing is recorded or sent.

// Chromium only, and missing from TypeScript's own list.
declare const MediaStreamTrackProcessor: {
  new (init: { track: MediaStreamTrack }): { readable: ReadableStream<VideoFrame> }
}

/**
 * Whether sharing one window slows Windows down there. Until Windows 11 24H2, Windows never forgets a "capture item"
 * made for a window, and Chromium makes one for every picture. Each one slows the Start menu, taskbar and Alt+Tab a bit
 * more, until Explorer restarts. Sharing the entire screen doesn't do it. More in docs/SCREEN-READING.md.
 */
export const windowSharingLeaks = (platform = '', version = '') => platform === 'Windows' && !(parseInt(version) >= 19)

interface BrowserInfo {
  platform: string
  getHighEntropyValues: (of: string[]) => Promise<{ platformVersion?: string }>
}

/** The same for this computer. Only Chromium has this information, and only Chromium has the problem. */
export const leaksHere: Promise<boolean> = (async () => {
  const info = (globalThis.navigator as { userAgentData?: BrowserInfo } | undefined)?.userAgentData
  if (info?.platform !== 'Windows') return false
  const version = await info.getHighEntropyValues(['platformVersion']).then((v) => v.platformVersion, () => '')
  return windowSharingLeaks(info.platform, version)
})()

export const canShareScreen = () => !!navigator.mediaDevices?.getDisplayMedia

export function toCanvas(source: CanvasImageSource, width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d', { willReadFrequently: true })!.drawImage(source, 0, 0, width, height)
  return canvas
}

export interface SharedWindow {
  /** The newest picture, or null before the first one. `width` makes it that wide at most, which is much quicker for big windows. */
  grab: (width?: number) => HTMLCanvasElement | null
  /** Only a part of the newest picture, at full size. `part`: in parts of its width and height. */
  grabPart: (part: { x: number; y: number; w: number; h: number }) => { picture: ImageData; windowWidth: number; windowHeight: number } | null
  /** No new pictures are coming, usually because the window is minimized. */
  paused: () => boolean
  /** Sharing this slows Windows down: see `windowSharingLeaks`. */
  leaks: boolean
  /** `why` is shown in the sharing bar, for when the user didn't stop it: "because …". */
  stop: (why?: string) => void
}

/** What's being shared now, for the bar on every page (SharingBar.tsx). */
export interface Sharing {
  /** The part of the app that reads it. */
  usedFor: string
  /** 'monitor', 'window' or 'browser' (a tab). Not every browser says. */
  surface?: string
  /** Stops it from anywhere in the app, and lets the part that reads it know. */
  end: () => void
}

/** How the last one ended. A new object each time. */
export interface SharingStopped {
  usedFor: string
  why?: string
}

let current: { sharing: Sharing; stop: () => void } | null = null
let stoppedLast: SharingStopped | null = null
const listeners = new Set<() => void>()
function setCurrent(to: typeof current) {
  current = to
  listeners.forEach((tell) => tell())
}

export const getSharing = () => current?.sharing ?? null
export const getSharingStopped = () => stoppedLast
/** Tells when either of them changes. */
export function onSharing(tell: () => void) {
  listeners.add(tell)
  return () => void listeners.delete(tell)
}

/** `inApp`: stopped with the bar's button. Otherwise in the browser, or what was shared is gone. */
type OnEnd = (inApp: boolean) => void

/**
 * Asks which window to share, then calls `onTick` `perSecond` times a second. Rejects with a NotAllowedError when
 * the user cancels. `usedFor` is shown in the sharing bar. `onEnd` runs when the sharing is stopped by anything but
 * `stop`. Only one is shared at a time: a new one ends the one before.
 */
export async function shareWindow(usedFor: string, onTick: () => void, onEnd: OnEnd, perSecond = 5): Promise<SharedWindow> {
  const leaky = await leaksHere
  const stream = await navigator.mediaDevices.getDisplayMedia({
    // Where it leaks, the entire screen is offered first, and there are no more pictures than looks: every one counts.
    video: { displaySurface: leaky ? 'monitor' : 'window', frameRate: leaky ? perSecond : perSecond * 2 },
    audio: false,
  })
  current?.stop()
  try {
    return read(stream, usedFor, onTick, onEnd, perSecond, leaky)
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop())
    throw e
  }
}

function read(stream: MediaStream, usedFor: string, onTick: () => void, onEnd: OnEnd, perSecond: number, leaky: boolean): SharedWindow {
  const track = stream.getVideoTracks()[0]
  let stopped = false
  let reader: ReadableStreamDefaultReader<VideoFrame> | null = null
  let frame: VideoFrame | null = null
  let video: HTMLVideoElement | null = null
  let part: HTMLCanvasElement | null = null // kept, because this one is used many times a second

  // Straight from the shared window, these keep coming while this tab is hidden. A <video> may not.
  async function pump() {
    reader = new MediaStreamTrackProcessor({ track }).readable.getReader()
    for (;;) {
      const { value, done } = await reader.read()
      if (done) return
      if (stopped) {
        value.close()
        return
      }
      frame?.close()
      frame = value
    }
  }
  if ('MediaStreamTrackProcessor' in window) pump().catch(console.error)
  else {
    video = document.createElement('video')
    video.srcObject = stream
    video.muted = true
    video.play().catch(console.error)
  }

  // Browsers slow down a hidden tab's own timers, but not a worker's.
  const script = URL.createObjectURL(new Blob([`let busy = false
onmessage = () => (busy = false)
setInterval(() => { if (!busy) { busy = true; postMessage(0) } }, ${1000 / perSecond})`]))
  const timer = new Worker(script)
  // It waits for an answer: looks that pile up on a slow computer would leave no time for anything else.
  timer.onmessage = () => {
    try {
      onTick()
    } finally {
      timer.postMessage(0)
    }
  }

  function stop(why?: string) {
    if (stopped) return
    stopped = true
    timer.terminate()
    URL.revokeObjectURL(script)
    stream.getTracks().forEach((t) => t.stop())
    reader?.cancel().catch(() => {}) // lets go of pictures still waiting to be read
    frame?.close()
    frame = null
    if (video) {
      video.pause()
      video.srcObject = null
      video = null
    }
    part = null
    if (current?.stop === stop) {
      stoppedLast = { usedFor, why }
      setCurrent(null)
    }
  }
  function end(inApp: boolean) {
    if (stopped) return
    stop()
    onEnd(inApp)
  }
  track.addEventListener('ended', () => end(false))
  const surface = track.getSettings().displaySurface
  setCurrent({ sharing: { usedFor, surface, end: () => end(true) }, stop })
  return {
    grabPart: (at) => {
      const source = frame ?? video
      const [w, h] = frame ? [frame.displayWidth, frame.displayHeight] : [video?.videoWidth ?? 0, video?.videoHeight ?? 0]
      if (!source || !w) return null
      const [x, y, width, height] = [at.x * w, at.y * h, at.w * w, at.h * h].map(Math.round)
      part ??= document.createElement('canvas')
      if (part.width !== width || part.height !== height) [part.width, part.height] = [width, height]
      const ctx = part.getContext('2d', { willReadFrequently: true })!
      ctx.drawImage(source, x, y, width, height, 0, 0, width, height)
      return { picture: ctx.getImageData(0, 0, width, height), windowWidth: w, windowHeight: h }
    },
    grab: (most = Infinity) => {
      const source = frame ?? video
      const [w, h] = frame ? [frame.displayWidth, frame.displayHeight] : [video?.videoWidth ?? 0, video?.videoHeight ?? 0]
      if (!source || !w) return null
      const scale = Math.min(1, most / w)
      return toCanvas(source, Math.round(w * scale), Math.round(h * scale))
    },
    paused: () => track.muted,
    leaks: leaky && surface === 'window',
    stop,
  }
}
