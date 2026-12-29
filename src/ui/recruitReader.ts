import { matchTag, nextReading, nextTimer, readTimer, type TagReading, type TimerMemory } from '../calc/recruit'
import { findTagButtons, keepDigits, pickedButtons, timerBox, type Box } from '../calc/recruitscreen'
import type { RecruitConfig } from '../games/recruit/types'
import { closeOcr, loadOcr, readLine } from '../lib/ocr'
import { shareWindow, toCanvas, type SharedWindow } from '../lib/screen'
import { warnIfLeaking } from './notices'

export type ReaderState =
  /** `tags`: the last set, still shown after sharing stopped. */
  | { kind: 'idle'; note?: string; tags?: string[] }
  | { kind: 'starting' }
  /** The tag buttons aren't on screen. */
  | { kind: 'nothing' }
  | { kind: 'paused' }
  | { kind: 'error'; message: string }
  | TagReading

const FORGOTTEN_MS = 10 * 60_000 // recruiting takes a few minutes at most

const READ_MS = 1000 // how often the text is read; in between, it only glances at the tag buttons
const LOOK_WIDTH = 1000 // wide enough to find the buttons, and quick

/** One button, enlarged, as black text on white. */
function cropTag(frame: HTMLCanvasElement, box: Box): HTMLCanvasElement {
  const [insetX, insetY] = [box.w * 0.04, box.h * 0.14]
  const [w, h] = [box.w - insetX * 2, box.h - insetY * 2]
  const [height, pad] = [90, 16]
  const width = Math.round((w / h) * height)
  const canvas = document.createElement('canvas')
  canvas.width = width + pad * 2
  canvas.height = height + pad * 2
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = 'white'
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.drawImage(frame, box.x + insetX, box.y + insetY, w, h, pad, pad, width, height)
  const picture = ctx.getImageData(pad, pad, width, height)
  const px = picture.data
  // Red is low on both dark and blue buttons, and high on the white text.
  for (let i = 0; i < px.length; i += 4) px[i] = px[i + 1] = px[i + 2] = 255 - ((px[i] - 70) / 150) * 255
  ctx.putImageData(picture, pad, pad)
  return canvas
}

/** The timer's digits, enlarged and moved together: the wide gaps make up digits that aren't there. */
function cropTimer(frame: HTMLCanvasElement, box: Box): HTMLCanvasElement {
  const [height, gap, pad] = [120, 14, 24]
  const width = Math.round((box.w / box.h) * height)
  const whole = document.createElement('canvas')
  whole.width = width
  whole.height = height
  const ctx = whole.getContext('2d', { willReadFrequently: true })!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(frame, box.x, box.y, box.w, box.h, 0, 0, width, height)
  const picture = ctx.getImageData(0, 0, width, height)
  const digits = keepDigits(picture.data, width, height)
  ctx.putImageData(picture, 0, 0)
  const canvas = document.createElement('canvas')
  canvas.width = digits.reduce((sum, d) => sum + d.w + gap, pad * 2)
  canvas.height = height
  const out = canvas.getContext('2d')!
  out.fillStyle = 'white'
  out.fillRect(0, 0, canvas.width, height)
  let at = pad
  for (const d of digits) {
    out.drawImage(whole, d.x - 2, 0, d.w + 4, height, at - 2, 0, d.w + 4, height)
    at += d.w + gap
  }
  return canvas
}

/** Tiny copies, to tell whether anything changed without reading it all again. */
const thumbnail = (crop: HTMLCanvasElement) => toCanvas(crop, 48, 16).getContext('2d')!.getImageData(0, 0, 48, 16).data
const same = (a: Uint8ClampedArray[], b: Uint8ClampedArray[] | null) =>
  !!b && a.every((one, i) => one.reduce((sum, v, p) => sum + Math.abs(v - b[i][p]), 0) / one.length < 4)

/** Reads the recruitment tags from a shared window or a screenshot, and reports what it sees. */
export class RecruitReader {
  private shared: SharedWindow | null = null
  private busy = false
  private asking = false // the browser's question which window to share is open
  private run = 0 // goes up when a share starts or stops, so late results are dropped
  private lastTags: string[] | null = null
  private lastBoxes: Box[] | null = null
  private lastLook: Uint8ClampedArray[] | null = null
  private lastGlance: Uint8ClampedArray[] | null = null // the tags as last read, in the small picture
  private changing: Uint8ClampedArray[] | null = null // the glance before, while they look different
  private readAt = 0
  private timer: TimerMemory = { misses: 0 }
  private used = 0 // when sharing started, or last brought new tags
  private usedTags = ''
  private cfg: RecruitConfig
  private onState: (s: ReaderState) => void
  private onPicture: (frame: HTMLCanvasElement, boxes: Box[]) => void
  /** Whether sharing looks forgotten: no new tags for a long time. */
  private onForgotten: (forgotten: boolean) => void
  /** The time set in the game, like "1:20". Null when it can't be read, undefined before that. */
  private onTimer: (timer: string | null | undefined) => void
  /** Which of the five tags are picked in the game. */
  private onPicked: (picked: boolean[]) => void

  constructor(
    cfg: RecruitConfig,
    onState: (s: ReaderState) => void,
    onPicture: (frame: HTMLCanvasElement, boxes: Box[]) => void,
    onForgotten: (forgotten: boolean) => void,
    onTimer: (timer: string | null | undefined) => void,
    onPicked: (picked: boolean[]) => void,
  ) {
    this.cfg = cfg
    this.onState = onState
    this.onPicture = onPicture
    this.onForgotten = onForgotten
    this.onTimer = onTimer
    this.onPicked = onPicked
  }

  /** True once a window is shared. */
  async start(): Promise<boolean> {
    if (this.asking) return false
    this.stop()
    const run = this.run
    try {
      this.asking = true
      const shared = await shareWindow(
        'Recruitment helper',
        () => void this.tick(),
        (inApp) => {
          this.stop()
          this.onState({ kind: 'idle', note: inApp ? undefined : 'Sharing ended: the game was closed, or sharing was stopped in the browser.' })
        },
      ).finally(() => (this.asking = false))
      if (run !== this.run) {
        shared.stop() // left the page while choosing
        return false
      }
      this.shared = shared
      warnIfLeaking(shared)
      this.keepGoing()
    } catch (e) {
      if (run !== this.run) return false
      const cancelled = e instanceof DOMException && e.name === 'NotAllowedError'
      this.onState(cancelled ? { kind: 'idle', note: 'No window was shared.' } : { kind: 'error', message: `Sharing didn't work: ${text(e)}` })
      return false
    }
    this.onState({ kind: 'starting' })
    loadOcr().catch(() => {}) // a failure shows up when reading
    return true
  }

  /** Sharing is wanted: ask again only after another long time without new tags. */
  keepGoing() {
    this.used = Date.now()
    this.onForgotten(false)
  }

  stop(why?: string) {
    this.run++
    this.onForgotten(false)
    this.shared?.stop(why)
    this.shared = null
    this.forget()
  }

  /** For leaving the page. `why`: for the sharing bar. */
  close(why?: string) {
    this.stop(why)
    closeOcr()
  }

  async readFile(file: Blob) {
    this.stop()
    this.onState({ kind: 'starting' })
    const run = this.run
    try {
      const picture = await createImageBitmap(file)
      try {
        if (run === this.run) await this.look(toCanvas(picture, picture.width, picture.height))
      } finally {
        picture.close()
      }
    } catch (e) {
      if (run === this.run) this.onState({ kind: 'error', message: `Couldn't read that picture: ${text(e)}` })
    }
  }

  private forget() {
    this.lastTags = this.lastBoxes = this.lastLook = this.lastGlance = this.changing = null
    this.timer = { misses: 0 }
    this.onTimer(undefined)
  }

  private async tick() {
    if (!this.shared || this.busy) return
    if (Date.now() - this.used > FORGOTTEN_MS) this.onForgotten(true)
    if (this.shared.paused()) {
      this.forget()
      this.onState({ kind: 'paused' })
      return
    }
    const since = performance.now() - this.readAt
    const glance = this.glance()
    // Not halfway through a change, unless it goes on and on (something may be moving over them).
    if (glance !== 'settled' && since < (glance === 'changing' ? READ_MS * 2 : READ_MS)) return
    const frame = this.shared.grab()
    if (!frame) return
    this.readAt = performance.now()
    const run = this.run
    this.busy = true
    try {
      await this.look(frame)
    } catch (e) {
      if (run === this.run) this.onState({ kind: 'error', message: `Reading didn't work, trying again: ${text(e)}` })
    } finally {
      this.busy = false
    }
  }

  /**
   * A quick look at the tag buttons only, so picking one shows right away. `settled`: they have other
   * text now and stopped changing, so it's time to read. Null when there's nothing to compare with.
   */
  private glance(): 'same' | 'changing' | 'settled' | null {
    const small = this.lastGlance && this.shared!.grab(LOOK_WIDTH)
    if (!small) return null
    const boxes = this.lastBoxes!
    const now = boxes.map((b) => thumbnail(cropTag(small, b)))
    if (same(now, this.lastGlance)) {
      this.changing = null
      this.onPicked(pickedButtons(small.getContext('2d')!.getImageData(0, 0, small.width, small.height).data, small.width, boxes))
      return 'same'
    }
    const settled = same(now, this.changing)
    this.changing = settled ? null : now
    return settled ? 'settled' : 'changing'
  }

  private async look(frame: HTMLCanvasElement) {
    const run = this.run
    const scale = Math.min(1, LOOK_WIDTH / frame.width)
    const [w, h] = [Math.round(frame.width * scale), Math.round(frame.height * scale)]
    const smaller = toCanvas(frame, w, h)
    const small = smaller.getContext('2d')!.getImageData(0, 0, w, h)
    const found = findTagButtons(small.data, w, h, this.lastBoxes)
    const boxes = (found ?? []).map((b) => ({ x: b.x / scale, y: b.y / scale, w: b.w / scale, h: b.h / scale }))
    const time = found && timerBox(boxes)
    this.onPicture(frame, time ? [...boxes, time] : boxes)
    if (!found) {
      this.forget()
      this.onState({ kind: 'nothing' })
      return
    }
    // A clipped screenshot can leave the timer out.
    if (time!.y >= 0) {
      // Every time, not only when it looks different: one digit is a small change, and it reads quickly.
      const timer = readTimer(this.cfg, await readLine(cropTimer(frame, time!), '0123456789'))
      if (run !== this.run) return
      this.timer = nextTimer(this.timer, timer)
      this.onTimer(this.shared ? this.timer.shown : timer) // a screenshot is read only once
    }
    const crops = boxes.map((b) => cropTag(frame, b))
    const look = crops.map(thumbnail)
    // Together with the tags, so new tags never show up with the old ones' picks.
    const picked = pickedButtons(small.data, w, found)
    if (same(look, this.lastLook)) {
      this.onPicked(picked)
      return
    }
    const read: string[] = []
    for (const crop of crops) {
      read.push(await readLine(crop))
      if (run !== this.run) return // after leaving the page, the next line would load the text reader again
    }
    const reading = nextReading(read.map((t) => matchTag(t, this.cfg.tags)), this.lastTags)
    if (reading.kind === 'clear') {
      this.lastTags = reading.tags
      this.lastBoxes = found
      this.lastLook = look
      this.lastGlance = found.map((b) => thumbnail(cropTag(smaller, b)))
      if (this.shared && reading.tags.join() !== this.usedTags) {
        this.usedTags = reading.tags.join()
        this.keepGoing()
      }
    } else this.lastLook = this.lastGlance = null // look again next time
    this.onState(reading)
    this.onPicked(picked)
  }
}

const text = (e: unknown) => (e instanceof Error ? e.message : String(e))
