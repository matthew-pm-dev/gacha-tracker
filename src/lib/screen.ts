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
  stop: () => void
}

let stopLast: (() => void) | null = null

/**
 * Asks which window to share, then calls `onTick` `perSecond` times a second. Rejects with a NotAllowedError when
 * the user cancels. `onEnd` runs when the sharing is stopped from outside the app. Only one is shared at a time: a new
 * one ends the one before.
 */
export async function shareWindow(onTick: () => void, onEnd: () => void, perSecond = 5): Promise<SharedWindow> {
  const leaky = await leaksHere
  const stream = await navigator.mediaDevices.getDisplayMedia({
    // Where it leaks, the entire screen is offered first, and there are no more pictures than looks: every one counts.
    video: { displaySurface: leaky ? 'monitor' : 'window', frameRate: leaky ? perSecond : perSecond * 2 },
    audio: false,
  })
  stopLast?.()
  try {
    return read(stream, onTick, onEnd, perSecond, leaky)
  } catch (e) {
    stream.getTracks().forEach((t) => t.stop())
    throw e
  }
}

function read(stream: MediaStream, onTick: () => void, onEnd: () => void, perSecond: number, leaky: boolean): SharedWindow {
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

  function stop() {
    if (stopped) return
    stopped = true
    if (stopLast === stop) stopLast = null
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
  }
  stopLast = stop
  track.addEventListener('ended', () => {
    stop()
    onEnd()
  })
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
    leaks: leaky && track.getSettings().displaySurface === 'window',
    stop,
  }
}
