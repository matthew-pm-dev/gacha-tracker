import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { GearConfig } from '../games/gear/types'
import { openReaders } from '../lib/ocr'
import { shareWindow } from '../lib/screen'
import { GearReader } from './gearReader'

vi.mock('../lib/ocr', () => ({ openReaders: vi.fn() }))
vi.mock('../lib/screen', () => ({ shareWindow: vi.fn() }))

const cancel = () => Promise.reject(new DOMException('', 'NotAllowedError'))
const reader = () => new GearReader({} as GearConfig, () => {}, () => {})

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
