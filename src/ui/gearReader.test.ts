import { beforeEach, describe, expect, it, vi } from 'vitest'
import { genshinGear } from '../games/gear/genshin'
import type { GearConfig } from '../games/gear/types'
import { openReaders } from '../lib/ocr'
import { shareWindow } from '../lib/screen'
import { cutLine } from '../calc/gearscreen'
import { genshinPanel, panelLines } from '../games/gear/panels/genshin'
import { GearReader, type SeenPiece } from './gearReader'

vi.mock('../calc/gearscreen', async (real) => ({ ...(await real<object>()), cutLine: vi.fn() }))
vi.mock('../lib/ocr', () => ({ openReaders: vi.fn() }))
vi.mock('../lib/screen', () => ({ shareWindow: vi.fn() }))

/** Genshin's, but the tests say what's in view. */
const panel = { ...genshinPanel, find: vi.fn<typeof genshinPanel.find>(), replaced: vi.fn(() => false) }

const cancel = () => Promise.reject(new DOMException('', 'NotAllowedError'))
const reader = () => new GearReader({} as GearConfig, panel, () => {}, () => {})

describe('the text readers', () => {
  const close = vi.fn()
  beforeEach(() => {
    vi.resetAllMocks()
    vi.mocked(shareWindow).mockImplementation(async () => ({ stop: () => {} }) as never)
    vi.mocked(openReaders).mockImplementation(async () => ({ read: async () => '', close }))
  })

  it('are kept when the next share is cancelled, and closed at the end', async () => {
    const r = reader()
    expect(await r.start()).toBe(true)
    r.stop()
    vi.mocked(shareWindow).mockImplementationOnce(cancel)
    expect(await r.start()).toBe(false)
    expect(await r.start()).toBe(true)
    expect(openReaders).toHaveBeenCalledTimes(1)
    r.close()
    await Promise.resolve()
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('are loaded again after loading failed', async () => {
    const r = reader()
    vi.mocked(openReaders).mockRejectedValueOnce(new Error('offline'))
    expect(await r.start()).toBe(false)
    expect(await r.start()).toBe(true)
    expect(openReaders).toHaveBeenCalledTimes(2)
  })
})

it('says when no artifact is in view, and when one is again', async () => {
  let look = () => {}
  const picture = { data: new Uint8ClampedArray(600 * 700 * 4), width: 600, height: 700 }
  vi.mocked(openReaders).mockImplementation(async () => ({ read: async () => '', close: () => {} }))
  vi.mocked(shareWindow).mockImplementation(async (_, onLook) => {
    look = onLook as () => void
    return { stop: () => {}, paused: () => false, grabPart: () => ({ picture, windowWidth: 1920, windowHeight: 1080 }) } as never
  })
  const said: string[] = []
  const r = new GearReader({ substatCount: 4, slots: [], substats: [] } as unknown as GearConfig, panel, (s) => said.push(s.kind), () => {})
  await r.start()
  r.do({ kind: 'keep' })
  said.length = 0
  const looks = (n: number, stars: boolean) => {
    panel.find.mockReturnValue(stars ? { y: 300, rarity: 5 } : null)
    for (let i = 0; i < n; i++) look()
  }
  looks(3, true)
  looks(5, false) // the game's own flicker between two artifacts
  looks(3, true)
  expect(said).toEqual([])
  looks(60, false)
  looks(3, true)
  expect(said).toEqual(['nothing', 'back'])
  r.close()
})

it('says what a piece is called that is in no set, and knows it once the player added one', async () => {
  let look = () => {}
  const view = { data: new Uint8ClampedArray(570 * 625 * 4), width: 570, height: 625 }
  const at = panelLines(300, 1)
  const lines = ['CRIT Rate+10.5%', 'CRIT DMG+21.0%', 'Elemental Mastery+42', 'DEF+5.1%']
  vi.mocked(cutLine).mockImplementation(((data: unknown, _w: number, _h: number, box: { y: number }, look?: string) => {
    if (look === 'dark') return (data as { word: string }).word
    if (look === 'green') return box.y < 30 ? 'Madeup Set:(1)' : '2-Piece Set: HP'
    const i = at.substats.findIndex((b) => b.y === box.y)
    const texts: [number, string][] = [[at.level.y, '+20'], [at.slot.y, 'Flower of Life'], [at.mainName.y, 'HP'], [at.mainValue.y, '4,780'], [at.name.at(-1)!.y, 'Madeup Blossom Nobody Has']]
    return i >= 0 ? lines[i] : (texts.find(([y]) => y === box.y)?.[1] ?? '')
  }) as never)
  vi.mocked(openReaders).mockImplementation(async () => ({ read: async (t: unknown) => t as string, close: () => {} }) as never)
  vi.mocked(shareWindow).mockImplementation(async (_, onLook) => {
    look = onLook as () => void
    const grabPart = ({ h }: { h: number }) => ({ picture: h < 0.1 ? { data: { word: 'Remove' }, width: 195, height: 42 } : view, windowWidth: 2560, windowHeight: 1440 })
    return { stop: () => {}, paused: () => false, grabPart } as never
  })
  panel.find.mockReturnValue({ y: 300, rarity: 5 })
  const now = vi.spyOn(performance, 'now')
  let time = 0
  now.mockImplementation(() => time)
  let last: SeenPiece['details']
  const r = new GearReader(genshinGear, panel, () => {}, (p) => (last = p.details))
  await r.start()
  r.do({ kind: 'keep' })
  const looks = async () => {
    for (let i = 0; i < 12; i++) {
      time += 300
      look()
      await new Promise((done) => setTimeout(done, 5))
    }
  }
  await looks()
  expect(last).toMatchObject({ piece: null, final: true, checked: true, unknown: { name: 'Madeup Blossom Nobody Has', set: 'Madeup Set', sure: true } })
  r.setCustom([{ name: 'Mine', pieces: { flower: 'Madeup Blossom Nobody Has' } }])
  await looks()
  expect(last).toMatchObject({ piece: { set: 'Mine', slot: 'flower' }, main: 'hp', final: true, unknown: null })
  now.mockRestore()
  r.close()
})

it('tells a piece in an empty slot from a worn one, and when it was put on', async () => {
  let look = () => {}
  let button = 'Equip'
  const view = { data: new Uint8ClampedArray(570 * 625 * 4), width: 570, height: 625 }
  const at = panelLines(300, 1)
  const lines = ['CRIT Rate+10.5%', 'CRIT DMG+21.0%', 'Elemental Mastery+42', 'DEF+5.1%']
  vi.mocked(cutLine).mockImplementation(((data: unknown, _w: number, _h: number, box: { y: number }, look?: string) => {
    if (look === 'dark') return (data as { word: string }).word
    if (look === 'green') return box.y < 30 ? 'Madeup Set:(1)' : '2-Piece Set: HP'
    const i = at.substats.findIndex((b) => b.y === box.y)
    const texts: [number, string][] = [[at.level.y, '+20'], [at.slot.y, 'Flower of Life'], [at.mainName.y, 'HP'], [at.mainValue.y, '4,780'], [at.name.at(-1)!.y, 'Madeup Blossom Nobody Has']]
    return i >= 0 ? lines[i] : (texts.find(([y]) => y === box.y)?.[1] ?? '')
  }) as never)
  vi.mocked(openReaders).mockImplementation(async () => ({ read: async (t: unknown) => t as string, close: () => {} }) as never)
  vi.mocked(shareWindow).mockImplementation(async (_, onLook) => {
    look = onLook as () => void
    const grabPart = ({ h }: { h: number }) => ({ picture: h < 0.1 ? { data: { word: button }, width: 195, height: 42 } : view, windowWidth: 2560, windowHeight: 1440 })
    return { stop: () => {}, paused: () => false, grabPart } as never
  })
  panel.find.mockReturnValue({ y: 300, rarity: 5 })
  const now = vi.spyOn(performance, 'now')
  let time = 0
  now.mockImplementation(() => time)
  let last: SeenPiece['details']
  const r = new GearReader(genshinGear, panel, () => {}, (p) => (last = p.details))
  await r.start()
  r.do({ kind: 'keep' })
  const looks = async () => {
    for (let i = 0; i < 12; i++) {
      time += 300
      look()
      await new Promise((done) => setTimeout(done, 5))
    }
  }
  r.setCustom([{ name: 'Mine', pieces: { flower: 'Madeup Blossom Nobody Has' } }])
  await looks()
  expect(last).toMatchObject({ piece: { set: 'Mine' }, own: false, slotEmpty: true, final: true })
  button = 'Remove'
  await looks()
  expect(last).toMatchObject({ own: true, slotEmpty: false })
  now.mockRestore()
  r.close()
})

describe('a match that goes off the screen', () => {
  const substats = [{ id: 'cr', value: 10.5 }, { id: 'cd', value: 21 }, { id: 'em', value: 42 }, { id: 'def%', value: 5.1 }]
  const shown = substats.map(({ id, value }) => {
    const stat = genshinGear.substats.find((x) => x.id === id)!
    return `${stat.label}+${stat.percent ? `${value.toFixed(1)}%` : value}`
  })
  const settle = () => new Promise((done) => setTimeout(done, 5))

  /** Finds it with one word on the button, and goes on to another piece with another one. Returns what was said about it. */
  async function run(first: string, last: string) {
    let look = () => {}
    let button = first
    const view = { data: new Uint8ClampedArray(570 * 625 * 4), width: 570, height: 625 }
    // In place of a picture of a line: what's written there.
    vi.mocked(cutLine).mockImplementation(((data: unknown, _w: number, _h: number, box: { y: number }, dark?: boolean) => {
      if (dark) return (data as { word: string }).word
      const at = panelLines(300, 1)
      const i = at.substats.findIndex((b) => b.y === box.y)
      return i >= 0 ? shown[i] : box.y === at.level.y ? '+20' : box.y === at.slot.y ? genshinGear.slots[0].label : ''
    }) as never)
    vi.mocked(openReaders).mockImplementation(async () => ({ read: async (t: unknown) => t as string, close: () => {} }) as never)
    vi.mocked(shareWindow).mockImplementation(async (_, onLook) => {
      look = onLook as () => void
      const grabPart = ({ h }: { h: number }) => ({ picture: h < 0.1 ? { data: { word: button }, width: 195, height: 42 } : view, windowWidth: 2560, windowHeight: 1440 })
      return { stop: () => {}, paused: () => false, grabPart } as never
    })
    panel.find.mockReturnValue({ y: 300, rarity: 5 })
    const said: string[] = []
    const r = new GearReader(genshinGear, panel, (s) => s.kind === 'answered' && said.push(s.piece.answer!), (p) => said.push(`${p.left ? 'left ' : ''}${p.own ? 'worn' : 'not worn'}${p.putOn ? ', put on' : ''}`))
    await r.start()
    r.do({ kind: 'find', wanted: [{ slot: genshinGear.slots[0].id, set: 'A', substats }] })
    look()
    await settle()
    look()
    await settle()
    button = last
    // Straight from being put on to the next piece, before the button is checked again.
    look()
    panel.replaced.mockReturnValueOnce(true)
    look()
    await settle()
    r.close()
    return said
  }
  const { own, other } = genshinGear.wearButton

  it('says when it was not put on', async () => {
    expect((await run(other, other)).slice(0, 2)).toEqual(['match', 'left not worn'])
  })
  it('sees that it was put on at the very last moment', async () => {
    expect((await run(other, own)).slice(0, 2)).toEqual(['match', 'left worn, put on'])
  })
  it("doesn't guess when the button can't be read", async () => {
    expect((await run('', '')).filter((x) => x.includes('worn'))).toEqual([])
  })
  it('has nothing to add when it was worn all along', async () => {
    expect((await run(own, own)).filter((x) => x.startsWith('left'))).toEqual([])
  })
})
