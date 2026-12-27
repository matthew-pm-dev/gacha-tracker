// Looking at another window, through the browser's screen sharing. Nothing is recorded or sent.

// Chromium only, and missing from TypeScript's own list.
declare const MediaStreamTrackProcessor: {
  new (init: { track: MediaStreamTrack }): { readable: ReadableStream<VideoFrame> }
}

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
  stop: () => void
}

/**
 * Asks which window to share, then calls `onTick` `perSecond` times a second. Rejects with a NotAllowedError when
 * the user cancels. `onEnd` runs when the sharing is stopped from outside the app.
 */
export async function shareWindow(onTick: () => void, onEnd: () => void, perSecond = 5): Promise<SharedWindow> {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'window', frameRate: perSecond * 2 }, audio: false })
  const track = stream.getVideoTracks()[0]
  let stopped = false
  let frame: VideoFrame | null = null
  let video: HTMLVideoElement | null = null

  // Straight from the shared window, these keep coming while this tab is hidden. A <video> may not.
  async function pump() {
    const reader = new MediaStreamTrackProcessor({ track }).readable.getReader()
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
    timer.terminate()
    URL.revokeObjectURL(script)
    track.stop()
    frame?.close()
    frame = null
  }
  track.addEventListener('ended', () => {
    stop()
    onEnd()
  })
  let part: HTMLCanvasElement | null = null // kept, because this one is used many times a second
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
    stop,
  }
}
