import { compareLines, fitsTogether, matchButton, matchMain, verdict, type Lines, type Substat } from '../calc/gear'
import { readName } from '../calc/customsets'
import { cutLine, FULL_HEIGHT, keepDarkest, type Ink } from '../calc/gearscreen'
import type { Box } from '../calc/recruitscreen'
import type { GearPanel, PanelLook, Part, PieceAt } from '../games/gear/panels/types'
import type { GearConfig, GearSet } from '../games/gear/types'
import { openReaders } from '../lib/ocr'
import { shareWindow, type SharedWindow } from '../lib/screen'
import { warnIfLeaking } from './notices'

const PER_SECOND = 20 // how often it looks
const BLEND = 30 // pictures combined to remove what drifts by
const READERS = 3
const GONE_AFTER = 10 // looks without the panel before saying so
const DETAILS_EVERY_MS = 200 // when something in them wasn't clear, with more pictures combined
const DETAILS_TRIES = 6
const PUT_ON_EVERY_MS = 500 // while one is open that can go in an empty slot: was it put on?
const FORGOTTEN_MS = 10 * 60_000 // sharing without anything to read
const SET_AFTER_MS = 350 // on a wrong piece, before its set is read again in a slot where the last one was right
const SET_TRIES = 3
const TRIES = 12 // readings of one piece before giving up on it

export interface PieceDetails {
  /** From the game's lists, never as read. Null while it isn't clear. */
  piece: { set: string; slot: string; name: string } | null
  /** Its name as read, when it's none of the list's, and then also its set's. `sure`: both came out the same twice. */
  unknown: { name: string; set: string | null; sure: boolean } | null
  main: string | null
  /** Whether the character on screen wears it. Null while it isn't clear. */
  own: boolean | null
  /** Nothing is worn in its slot. The game shows one all the same, the first in its list, without a click. */
  slotEmpty: boolean
  /** Whoever wears it, empty for nobody. */
  wornBy: string
  /** The substats were read the same twice, and can be together on one piece. */
  checked: boolean
  /** Everything is certain. */
  done: boolean
  /** It won't get any better than this. */
  final: boolean
}

/** One piece while it's on screen. */
export interface SeenPiece {
  n: number
  stars: number
  level: number | null
  lines: Lines
  /** The slot it's for. */
  slot: string | null
  /** The slot of the wanted piece it is, for a match. */
  found?: string
  /** The most lines it has in common with a wanted piece. */
  alike?: number
  /** Read after the substats, and only when they're wanted for keeping. */
  details?: PieceDetails
  /** When it came up, and how long until it was read or judged. */
  since: number
  took?: number
  /** Readings it needed. */
  tries: number
  answer?: 'match' | 'miss' | 'read' | 'not maxed' | 'gave up'
  /** For a miss: which piece it is. */
  is?: { set: string; slot: string }
  /** For a match, watched while it's on screen: whether the character wears it. */
  own?: boolean
  /** For a match: it went off the screen, and `own` is how it was at the very end. */
  left?: boolean
  /** It was put on while the app watched. */
  putOn?: boolean
  /** Substats the game recommends for the character on screen (true) or not (false), as far as this piece shows. */
  recommended?: Record<string, boolean>
  /** The panel, with what drifts by removed. */
  picture: ImageData
}

export type GearState =
  | { kind: 'idle'; note?: string }
  | { kind: 'starting' }
  /** No artifact in view: another screen is open, or something covers it. */
  | { kind: 'nothing' }
  /** One is in view again. */
  | { kind: 'back' }
  | { kind: 'paused' }
  | { kind: 'error'; message: string }
  /** `late`: the player has already gone on to another piece. */
  | { kind: 'answered'; piece: SeenPiece; late: boolean }

interface Current extends SeenPiece {
  at: PieceAt
  blended: number
  /** The substat line that differed from the wanted piece on its own, and how often. */
  odd: number
  reading: boolean
  detailsAt: number
  detailsTries: number
  /** For a match that isn't worn yet: the newest picture of the button. */
  button?: ImageData
}

type Readers = Awaited<ReturnType<typeof openReaders>>

/** `keep`: read worn pieces completely, to save them. `find`: only tell whether a piece is one of these. */
export type GearJob = { kind: 'off' } | { kind: 'keep' } | { kind: 'find'; wanted: { slot: string; set: string; substats: Substat[] }[] }

/** Reads one piece of gear after another from a shared window, and says whether each is one that's looked for. */
export class GearReader {
  private job: GearJob = { kind: 'off' }
  private rightSetIn: string | null = null // the slot where the last piece was of the right set
  private used = 0 // when something was last read
  private shared: SharedWindow | null = null
  private readers: Promise<Readers> | null = null
  private run = 0
  private asking = false // the browser's question which window to share is open
  private count = 0
  private missing = 0
  private ready = false // the text readers are loaded and warmed up
  private current: Current | null = null
  private last: Current | null = null // the last one answered
  private cfg: GearConfig
  private panel: GearPanel
  private custom: GearSet[] = []
  private onState: (s: GearState) => void
  private onDetails: (p: SeenPiece) => void

  constructor(cfg: GearConfig, panel: GearPanel, onState: (s: GearState) => void, onDetails: (p: SeenPiece) => void) {
    this.cfg = cfg
    this.panel = panel
    this.onState = onState
    this.onDetails = onDetails
  }

  /** `onShared`: straight after the player picked what to share, before the rest is ready. */
  async start(onShared?: () => void): Promise<boolean> {
    if (this.asking) return false
    this.stop()
    const run = this.run
    try {
      this.asking = true
      const shared = await shareWindow(
        'Loadouts',
        () => this.tick(),
        (inApp) => {
          this.stop()
          this.onState({ kind: 'idle', note: inApp ? undefined : 'Sharing ended.' })
        },
        PER_SECOND,
      ).finally(() => (this.asking = false))
      if (run !== this.run) {
        shared.stop()
        return false
      }
      this.shared = shared
      onShared?.()
      warnIfLeaking(shared)
      this.used = performance.now()
      this.onState({ kind: 'starting' })
      this.readers ??= openReaders(READERS).catch((e: unknown) => {
        this.readers = null // so the next try loads them again
        throw e
      })
      await this.readers
      if (run !== this.run) return false
      this.ready = true
      return true
    } catch (e) {
      if (run !== this.run) return false
      this.stop()
      const cancelled = e instanceof DOMException && e.name === 'NotAllowedError'
      this.onState(cancelled ? { kind: 'idle', note: 'No window was shared.' } : { kind: 'error', message: `Sharing didn't work: ${e instanceof Error ? e.message : String(e)}` })
      return false
    }
  }

  stop(why?: string) {
    this.run++
    this.shared?.stop(why)
    this.shared = null
    this.current = this.last = null
    this.missing = 0
  }

  get sharing() {
    return !!this.shared
  }

  /** What to do from now on. What's on screen now is read again. */
  do(job: GearJob) {
    this.job = job
    this.current = this.last = null
    this.missing = 0
    this.used = performance.now()
    this.rightSetIn = null
  }

  /** Sets the player added, besides the game's list. A piece on screen that wasn't in any is looked at again. */
  setCustom(sets: GearSet[]) {
    this.custom = sets
    const { current } = this
    if (!current?.details || current.details.piece) return
    current.details = { ...current.details, final: false }
    current.detailsTries = 0
  }

  /** The last piece it saw, for a picture of what went wrong. */
  get lastSeen(): SeenPiece | null {
    return this.current ?? this.last
  }

  /** For leaving the page. `why`: for the sharing bar. */
  close(why?: string) {
    this.stop(why)
    this.readers?.then((r) => r.close()).catch(() => {})
    this.readers = null
    this.ready = false
  }

  private tick() {
    if (!this.shared || !this.ready) return
    if (performance.now() - this.used > FORGOTTEN_MS) {
      this.stop('because nothing was read for 10 minutes')
      this.onState({ kind: 'idle', note: 'Sharing stopped by itself, because nothing was read for 10 minutes.' })
      return
    }
    if (this.job.kind === 'off') return
    if (this.shared.paused()) {
      this.current = null
      this.onState({ kind: 'paused' })
      return
    }
    const began = performance.now()
    const got = this.shared.grabPart(this.panel.part)
    if (!got) return
    const { picture } = got
    const scale = got.windowHeight / FULL_HEIGHT
    const found = this.panel.find(picture, scale)
    if (!found) {
      if (++this.missing === GONE_AFTER) {
        void this.lastLook(this.current)
        this.current = null
        this.onState({ kind: 'nothing' })
      }
      return
    }
    if (this.missing >= GONE_AFTER) this.onState({ kind: 'back' })
    this.missing = 0
    const cur = this.current
    const moved = !cur || Math.abs(cur.at.y - found.y) > 4 * scale || cur.picture.width !== picture.width
    if (moved || this.panel.replaced(cur.picture, picture, { ...cur.at, scale })) {
      const next: Current = {
        n: 0, stars: found.rarity, level: null, slot: null, lines: Array.from({ length: this.cfg.substatCount }, () => null), since: began, tries: 0,
        picture, at: { ...found, scale }, blended: 1, odd: 0, reading: false, detailsAt: 0, detailsTries: 0,
      }
      void this.lastLook(cur)
      this.current = next
      this.used = began
      void this.read(next)
    } else {
      // Never lower than it is: something bright can only hide a part of it.
      cur.stars = cur.at.rarity = Math.max(cur.stars, found.rarity)
      if (cur.blended++ < BLEND) keepDarkest(cur.picture.data, picture.data)
      if (!cur.answer && !cur.reading) void this.read(cur)
      if (cur.answer === 'read' && !cur.details?.final && !cur.reading && began - cur.detailsAt > DETAILS_EVERY_MS)
        void this.readDetails(cur)
      if (cur.answer === 'read' && cur.details?.final && cur.details.slotEmpty && !cur.reading && began - cur.detailsAt > PUT_ON_EVERY_MS) void this.checkPutOn(cur)
      if (cur.answer === 'match' && !cur.own) cur.button = this.shared.grabPart(this.panel.button)?.picture
      if (cur.answer === 'match' && !cur.own && !cur.reading && began - cur.detailsAt > DETAILS_EVERY_MS) void this.checkWorn(cur)
      // Reading the name takes the readers' time, so while the filter seems right it waits until the player stops at a piece.
      if (cur.answer === 'miss' && !cur.is && !cur.reading && cur.detailsTries < SET_TRIES && began - cur.detailsAt > DETAILS_EVERY_MS && (cur.slot !== this.rightSetIn || began - cur.since > SET_AFTER_MS))
        void this.readSet(cur)
    }
  }

  /** Reads what's still missing of a piece, then answers if that's enough. */
  private async read(p: Current) {
    const run = this.run
    const { panel } = this
    p.reading = true
    p.tries++
    try {
      const look = await this.look(p)
      await Promise.all([
        ...panel.substats(look, p.lines.map((l) => !l)).map(async (line, i) => {
          const read = await line
          p.lines[i] ??= read
        }),
        p.slot === null && panel.slot(look).then((slot) => (p.slot = slot)),
        p.level === null && panel.level(look).then((level) => (p.level = level)),
      ])
      if (run !== this.run) return
      this.judge(p)
    } catch (e) {
      if (run === this.run) this.onState({ kind: 'error', message: `Reading didn't work, trying again: ${e instanceof Error ? e.message : String(e)}` })
    } finally {
      p.reading = false
      // Gone from the screen before it was done: one more try with the pictures there are.
      if (run === this.run && !p.answer && this.current !== p && p.tries < 3) void this.read(p)
    }
  }

  private judge(p: Current) {
    if (p.answer) return
    const full = p.lines.every((l) => l !== null)
    // Something large drifting by can look like another piece for a moment.
    if (this.last) {
      const { same, different } = compareLines(p.lines, this.last.lines)
      // Where values come in few sizes, two slots can have the same substats.
      const sameSlot = !p.slot || !this.last.slot || p.slot === this.last.slot
      if (!different && same >= 2 && sameSlot) {
        if (full || p.tries >= TRIES) {
          p.answer = this.last.answer
          p.n = this.last.n
          p.found = this.last.found
          p.own = this.last.own
          p.is = this.last.is
        }
        return
      }
    }
    const lowLevel = p.level !== null && p.level !== this.cfg.maxLevel[p.stars]
    // Of a rarity that's never saved. Those can have fewer substats than there are lines.
    const never = p.level !== null && !this.cfg.maxLevel[p.stars] && Object.values(this.cfg.maxLevel).every((max) => p.level! < max)
    if (this.job.kind === 'keep') {
      if (lowLevel) return this.answer(p, 'not maxed')
      if (full && p.level !== null) return this.answer(p, 'read')
    } else if (this.job.kind === 'find') {
      if (never) return this.answer(p, 'miss')
      // Without a readable slot, it's compared with all of them.
      const here = this.job.wanted.filter((w) => w.slot === p.slot)
      const compared = (here.length ? here : this.job.wanted).map((w) => ({ ...w, ...compareLines(p.lines, w.substats), verdict: verdict(p.lines, w.substats) }))
      const match = compared.find((c) => c.verdict === 'match')
      p.alike = Math.max(0, ...compared.map((c) => c.same))
      if (match) {
        p.found = match.slot
        return this.answer(p, 'match')
      }
      if (compared.every((c) => c.verdict === 'miss' || (c.different && lowLevel))) return this.answer(p, 'miss')
      const close = compared.find((c) => c.different === 1 && c.same === c.substats.length - 1)
      if (close) {
        // Only one line is off: read it again before saying so.
        if (p.odd++ >= 2) return this.answer(p, 'miss')
        p.lines[close.odd[0]] = null
      }
    }
    if (!p.answer && p.tries >= TRIES) this.answer(p, 'gave up')
  }

  private answer(p: Current, answer: NonNullable<SeenPiece['answer']>) {
    p.answer = answer
    p.took = performance.now() - p.since
    p.n = ++this.count
    this.last = p
    this.onState({ kind: 'answered', piece: p, late: this.current !== p })
  }

  /** What the panel reads a piece with. */
  private async look(p: Current): Promise<PanelLook> {
    const readers = await this.readers!
    const { data, width, height } = p.picture
    return {
      cfg: this.cfg,
      at: p.at,
      picture: p.picture,
      read: (box, ink) => readers.read(cutLine(data, width, height, box, ink)),
      readPart: this.readPart,
    }
  }

  private readPart = async (part: Part, ink?: Ink, lines?: Box[]): Promise<string[] | null> => {
    const got = this.shared?.grabPart(part)?.picture
    if (!got) return null
    const readers = await this.readers!
    return Promise.all((lines ?? [{ x: 0, y: 0, w: got.width, h: got.height }]).map((b) => readers.read(cutLine(got.data, got.width, got.height, b, ink))))
  }

  private readButton = async () => matchButton(this.cfg, (await this.readPart(this.panel.button, this.panel.buttonInk))?.[0] ?? '')

  private async readName(p: Current) {
    const [look, sets] = await Promise.all([this.look(p), this.cfg.sets()])
    return this.panel.name(look, [...sets, ...this.custom])
  }

  /** Which set a wrong piece is of, in case the filter isn't set. */
  private async readSet(p: Current) {
    const { run, job } = this
    p.reading = true
    p.detailsAt = performance.now()
    p.detailsTries++
    try {
      const { piece } = await this.readName(p)
      if (run !== this.run || job !== this.job || job.kind !== 'find' || this.current !== p || !piece) return
      p.is = piece
      this.rightSetIn = job.wanted.some((w) => w.slot === piece.slot && w.set === piece.set) ? piece.slot : null
      this.onDetails(p)
    } finally {
      p.reading = false
    }
  }

  private recommended(p: Current): Record<string, boolean> {
    const marks = this.panel.recommended(p.picture, p.at)
    return Object.fromEntries(p.lines.flatMap((l, i) => (l && marks[i] !== null ? [[l.id, marks[i]]] : [])))
  }

  /** Whether a match is worn, or was just put on. */
  private async checkWorn(p: Current) {
    const run = this.run
    p.reading = true
    p.detailsAt = performance.now()
    try {
      const says = await this.readButton()
      if (run !== this.run || this.current !== p || says === null) return
      const own = says === 'own'
      p.putOn = own && p.own === false
      p.own = own
      p.recommended = this.recommended(p)
      if (own) this.onDetails(p)
    } finally {
      p.reading = false
    }
  }

  /** One that was open for an empty slot: tells it again once it's worn. */
  private async checkPutOn(p: Current) {
    const run = this.run
    p.reading = true
    p.detailsAt = performance.now()
    try {
      if ((await this.readButton()) !== 'own' || run !== this.run || this.current !== p) return
      p.details = { ...p.details!, own: true, slotEmpty: false }
      this.onDetails(p)
    } finally {
      p.reading = false
    }
  }

  /** A match went off the screen before it was seen being worn: how was its button at the very end? */
  private async lastLook(p: Current | null) {
    const { button } = p ?? {}
    if (!p || !button || p.own) return
    const { run, job } = this
    p.button = undefined
    const { width, height } = button
    const says = matchButton(this.cfg, await (await this.readers!).read(cutLine(button.data, width, height, { x: 0, y: 0, w: width, h: height }, this.panel.buttonInk)))
    if (run !== this.run || job !== this.job || says === null) return
    const own = says === 'own'
    p.putOn = own && p.own === false
    p.own = own
    p.left = true
    this.onDetails(p)
  }

  /** The rest of the panel, and the substats a second time. Not needed to tell pieces apart, so it comes after the answer. */
  private async readDetails(p: Current) {
    const { run, cfg, panel } = this
    p.reading = true
    p.detailsAt = performance.now()
    p.detailsTries++
    try {
      const look = await this.look(p)
      const old = p.details
      const [again, name, [label, value], says, wornBy] = await Promise.all([
        old?.checked ? p.lines : Promise.all(panel.substats(look)),
        old?.piece ? { piece: old.piece, text: '' } : this.readName(p),
        old?.main ? ['', ''] : panel.main(look),
        old && old.own !== null ? (old.own ? 'own' : old.slotEmpty ? 'empty' : 'other') : this.readButton(),
        old?.wornBy || panel.wornBy(look),
      ])
      const { piece } = name
      const own = says === null ? null : says === 'own'
      const unread = piece ? null : readName(name.text)
      const set = unread && (await panel.setName(look))
      if (run !== this.run || this.current !== p) return
      const unknown = unread ? { name: unread, set, sure: !!set && old?.unknown?.name === unread && old.unknown.set === set } : null
      const main = old?.main ?? (piece && matchMain(cfg, label, value, piece.slot, p.stars))
      const { same } = compareLines(again, p.lines)
      const checked = same === cfg.substatCount && fitsTogether(cfg, p.lines as Substat[], p.stars, main ?? undefined)
      // The later reading is from more pictures. It has to come out the same once more.
      if (!checked && again.every((l) => l)) p.lines = again
      // Without a name, nobody wears it or it couldn't be read: one more look.
      const done = !!piece && !!main && checked && own !== null && (!!wornBy || wornBy === null || (!own && p.detailsTries > 1))
      p.recommended = this.recommended(p)
      p.details = { piece, unknown, main, own, slotEmpty: says === 'empty', wornBy: wornBy ?? '', checked, done, final: done || (checked && !!unknown?.sure) || p.detailsTries >= DETAILS_TRIES }
      this.onDetails(p)
    } finally {
      p.reading = false
    }
  }
}
