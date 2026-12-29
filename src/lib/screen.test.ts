import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { getSharing, getSharingStopped, onSharing, shareWindow, windowSharingLeaks } from './screen'

describe('windowSharingLeaks', () => {
  it('is only about Windows before 11 24H2', () => {
    expect(windowSharingLeaks('Windows', '10.0.0')).toBe(true) // Windows 10
    expect(windowSharingLeaks('Windows', '15.0.0')).toBe(true) // 11 22H2 and 23H2
    expect(windowSharingLeaks('Windows', '19.0.0')).toBe(false) // 11 24H2
    expect(windowSharingLeaks('Windows', '')).toBe(true) // the browser won't say
    expect(windowSharingLeaks('macOS', '15.0.0')).toBe(false)
    expect(windowSharingLeaks()).toBe(false)
  })
})

/** A shared window that keeps count of what was let go. */
function fakeStream() {
  const listeners: (() => void)[] = []
  const track = (kind: string) => ({ kind, muted: false, stop: vi.fn(), getSettings: () => ({ displaySurface: 'window' }), addEventListener: (_: string, f: () => void) => listeners.push(f) })
  const [video, extra] = [track('video'), track('audio')]
  return { video, extra, end: () => listeners.forEach((f) => f()), getVideoTracks: () => [video], getTracks: () => [video, extra] }
}
const settle = () => new Promise((done) => setTimeout(done, 5))

describe('shareWindow', () => {
  let streams: ReturnType<typeof fakeStream>[]
  let frames: { close: ReturnType<typeof vi.fn> }[]
  let cancelled: number
  let workers: { terminate: ReturnType<typeof vi.fn> }[]
  beforeEach(() => {
    ;[streams, frames, workers, cancelled] = [[], [], [], 0]
    vi.stubGlobal('navigator', { mediaDevices: { getDisplayMedia: async () => (streams.push(fakeStream()), streams.at(-1)) } })
    vi.stubGlobal('Worker', class { terminate = vi.fn(); postMessage() {} constructor() { workers.push(this) } })
    class Processor {
      readable = new ReadableStream({
        start(c) {
          for (let i = 0; i < 3; i++) {
            frames.push({ close: vi.fn() })
            c.enqueue(frames.at(-1))
          }
        },
        cancel: () => void cancelled++,
      })
    }
    vi.stubGlobal('window', { MediaStreamTrackProcessor: Processor })
    vi.stubGlobal('MediaStreamTrackProcessor', Processor)
  })
  afterEach(() => vi.unstubAllGlobals())

  it('lets go of everything when stopped', async () => {
    const shared = await shareWindow('Test', () => {}, () => {})
    await settle()
    shared.stop()
    shared.stop()
    await settle()
    expect(streams[0].video.stop).toHaveBeenCalledTimes(1)
    expect(streams[0].extra.stop).toHaveBeenCalledTimes(1)
    expect(frames.map((f) => f.close.mock.calls.length)).toEqual([1, 1, 1])
    expect(cancelled).toBe(1)
    expect(workers[0].terminate).toHaveBeenCalledTimes(1)
    expect(shared.grab()).toBeNull()
  })

  it('lets go when sharing is ended from the browser', async () => {
    const onEnd = vi.fn()
    await shareWindow('Test', () => {}, onEnd)
    await settle()
    streams[0].end()
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(false)
    expect(getSharing()).toBeNull()
    expect(streams[0].video.stop).toHaveBeenCalled()
    expect(workers[0].terminate).toHaveBeenCalled()
  })

  it('never shares two at once', async () => {
    await shareWindow('Test', () => {}, () => {})
    const second = await shareWindow('Test', () => {}, () => {})
    expect(streams[0].video.stop).toHaveBeenCalledTimes(1)
    expect(streams[1].video.stop).not.toHaveBeenCalled()
    second.stop()
    expect(streams[1].video.stop).toHaveBeenCalledTimes(1)
  })

  it('says what is shared, and can be ended from anywhere in the app', async () => {
    const changes: (string | null)[] = []
    const forget = onSharing(() => changes.push(getSharing()?.usedFor ?? null))
    const onEnd = vi.fn()
    await shareWindow('One', () => {}, () => {})
    const two = await shareWindow('Two', () => {}, onEnd)
    expect(getSharing()).toMatchObject({ usedFor: 'Two', surface: 'window' })
    const { end } = getSharing()!
    end()
    end()
    streams[1].end()
    two.stop()
    expect(onEnd).toHaveBeenCalledExactlyOnceWith(true)
    expect(streams[1].video.stop).toHaveBeenCalledTimes(1)
    expect(workers[1].terminate).toHaveBeenCalledTimes(1)
    forget()
    expect(getSharingStopped()).toEqual({ usedFor: 'Two', why: undefined })
    const three = await shareWindow('Three', () => {}, () => {})
    three.stop('because of a test')
    three.stop()
    expect(getSharingStopped()).toEqual({ usedFor: 'Three', why: 'because of a test' })
    expect(changes).toEqual(['One', null, 'Two', null])
  })

  it.each([
    ['11 24H2', '19.0.0', { displaySurface: 'window', frameRate: 40 }, false],
    ['11 22H2', '15.0.0', { displaySurface: 'monitor', frameRate: 20 }, true],
  ])('asks for the right thing on Windows %s', async (_, platformVersion, video, leaks) => {
    const getDisplayMedia = vi.fn(async () => fakeStream())
    vi.stubGlobal('navigator', { userAgentData: { platform: 'Windows', getHighEntropyValues: async () => ({ platformVersion }) }, mediaDevices: { getDisplayMedia } })
    vi.resetModules() // it looks at the Windows version once, when loaded
    const fresh = await import('./screen')
    const shared = await fresh.shareWindow('Test', () => {}, () => {}, 20)
    expect(getDisplayMedia).toHaveBeenCalledWith({ video, audio: false })
    expect(shared.leaks).toBe(leaks)
    shared.stop()
  })

  it('stops the stream when setting up fails', async () => {
    vi.stubGlobal('Worker', class { constructor() { throw new Error('no workers') } })
    await expect(shareWindow('Test', () => {}, () => {})).rejects.toThrow('no workers')
    expect(getSharing()).toBeNull()
    expect(streams[0].video.stop).toHaveBeenCalledTimes(1)
  })
})
