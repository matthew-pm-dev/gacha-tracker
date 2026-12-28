import { afterEach, expect, it, vi } from 'vitest'
import type { RecruitConfig } from '../games/recruit/types'
import { toCanvas } from '../lib/screen'
import { RecruitReader } from './recruitReader'

vi.mock('../lib/ocr', () => ({ closeOcr: vi.fn(), loadOcr: vi.fn(), readLine: vi.fn() }))
vi.mock('../lib/screen', () => ({ shareWindow: vi.fn(), toCanvas: vi.fn() }))
afterEach(() => vi.unstubAllGlobals())

it('lets go of a screenshot, also when reading it fails or the page was left meanwhile', async () => {
  const pictures: { close: () => void }[] = []
  vi.stubGlobal('createImageBitmap', async () => (pictures.push({ close: vi.fn() }), pictures.at(-1)))
  vi.mocked(toCanvas).mockImplementation(() => {
    throw new Error('no memory')
  })
  const states: string[] = []
  const reader = new RecruitReader({} as RecruitConfig, (s) => states.push(s.kind), () => {}, () => {}, () => {}, () => {})
  await reader.readFile(new Blob())
  expect(states).toEqual(['starting', 'error'])
  expect(pictures[0].close).toHaveBeenCalledTimes(1)

  const reading = reader.readFile(new Blob())
  reader.close()
  await reading
  expect(pictures[1].close).toHaveBeenCalledTimes(1)
  expect(toCanvas).toHaveBeenCalledTimes(1)
})
