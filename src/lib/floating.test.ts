// @vitest-environment node
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { canFloat, FloatingWindow } from './floating'

/** Stands in for the browser's small window. */
function fakeWindow() {
  const events = new EventTarget()
  const element = () => ({ append: () => {}, className: '' })
  return {
    open: true,
    document: { head: element(), body: element(), createElement: element, importNode: (n: unknown) => n, documentElement: { dataset: {} as Record<string, string> } },
    addEventListener: events.addEventListener.bind(events),
    close() {
      this.open = false
      events.dispatchEvent(new Event('pagehide'))
    },
  }
}
const size = { width: 300, height: 200 }
let made: ReturnType<typeof fakeWindow>[]
beforeEach(() => {
  made = []
  vi.stubGlobal('document', { querySelectorAll: () => [], documentElement: { dataset: { look: 'genshin' } } })
  vi.stubGlobal('documentPictureInPicture', {
    requestWindow: async () => {
      made.push(fakeWindow())
      return made.at(-1)
    },
  })
})
afterEach(() => vi.unstubAllGlobals())

it('leaves no window behind, however often it opens and closes', async () => {
  const boxes: unknown[] = []
  const f = new FloatingWindow((b) => boxes.push(b))
  for (let i = 0; i < 20; i++) {
    await f.open(size)
    f.close()
  }
  expect([made.length, made.filter((w) => w.open).length, boxes.at(-1), boxes.length]).toEqual([20, 0, null, 40])
})

it('opens one window for two quick clicks, and none when it was closed while opening', async () => {
  const changes: unknown[] = []
  const f = new FloatingWindow((b) => changes.push(b))
  await Promise.all([f.open(size), f.open(size)])
  expect(made.length).toBe(1)
  expect(made[0].document.documentElement.dataset.look).toBe('genshin')
  f.close()
  changes.length = 0
  const opening = f.open(size)
  f.close()
  await opening
  expect([made.length, made[1].open, changes]).toEqual([2, false, []])
})

it('notices when the user closes it, and can open again', async () => {
  let box: unknown
  let user: unknown
  const f = new FloatingWindow((b, byUser) => ([box, user] = [b, byUser]))
  await f.open(size)
  expect(box).toBeTruthy()
  made[0].close()
  expect([box, user]).toEqual([null, true])
  await f.open(size)
  expect([made.length, made[1].open]).toEqual([2, true])
  f.close()
  expect([box, user]).toEqual([null, undefined])
})

it("says so when the browser can't or won't", async () => {
  vi.stubGlobal('documentPictureInPicture', { requestWindow: () => Promise.reject(new Error('no')) })
  expect(await new FloatingWindow(() => {}).open(size)).toBe(false)
  vi.stubGlobal('documentPictureInPicture', undefined)
  expect([canFloat(), await new FloatingWindow(() => {}).open(size)]).toEqual([false, false])
})
