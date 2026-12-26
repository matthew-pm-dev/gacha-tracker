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
  /** No new pictures are coming, usually because the window is minimized. */
  paused: () => boolean
  stop: () => void
}

/**
 * Asks which window to share, then calls `onTick` five times a second. Rejects with a NotAllowedError when
 * the user cancels. `onEnd` runs when the sharing is stopped from outside the app.
 */
export async function shareWindow(onTick: () => void, onEnd: () => void): Promise<SharedWindow> {
  const stream = await navigator.mediaDevices.getDisplayMedia({ video: { displaySurface: 'window', frameRate: 10 }, audio: false })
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
  const script = URL.createObjectURL(new Blob(['setInterval(() => postMessage(0), 200)']))
  const timer = new Worker(script)
  timer.onmessage = onTick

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
  return {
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
