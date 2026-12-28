// Reading text from pictures, on the user's own device (Tesseract). The library's files (about 7 MB)
// come from the app's own site, the first time something needs reading.
import dataUrl from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url'
import coreUrl from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url'
import type { Worker as Reader } from 'tesseract.js'
import workerUrl from 'tesseract.js/dist/worker.min.js?url'
import { grayPgm, toPgm } from './pgm'

const full = (url: string) => new URL(url, document.baseURI).href

const library = () => import('tesseract.js')

/**
 * Loads the small part of the library that changes its name with every update of the site. Call it when a page that
 * reads is opened: an update after that can't break it any more (see updates.ts).
 */
export const prepareOcr = () => void library().catch(() => {})

let loading: Promise<Reader> | null = null

async function newReader(): Promise<Reader> {
  const { createWorker, PSM } = await library()
  const reader = await createWorker('eng', 1, {
    workerPath: full(workerUrl),
    corePath: full(coreUrl),
    // The library adds "/eng.traineddata.gz" to this. The built file has another name, so that
    // goes after a "?", where it's ignored.
    langPath: `${full(dataUrl)}?file=`,
    cacheMethod: 'none', // the browser's own cache does it
  })
  await reader.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_LINE })
  return reader
}

/** Several readers sharing the work, for when many lines have to be read at once. About 50 MB each. */
export async function openReaders(count: number) {
  const opened = await Promise.allSettled(Array.from({ length: count }, newReader))
  const free = opened.flatMap((o) => (o.status === 'fulfilled' ? [o.value] : []))
  const closeAll = (readers: Reader[]) => readers.forEach((r) => void r.terminate())
  const failed = opened.find((o) => o.status === 'rejected')
  if (failed) {
    closeAll(free) // the ones that did load
    throw failed.reason
  }
  // The first few lines take much longer than the rest, so get those over with.
  const blank = new Blob([grayPgm(new Uint8ClampedArray(400 * 60).map((_, i) => (i % 400) % 23 < 4 && i > 6000 && i < 18000 ? 0 : 255), 400, 60)])
  try {
    await Promise.all(free.map(async (r) => { for (let i = 0; i < 4; i++) await r.recognize(blank) }))
  } catch (e) {
    closeAll(free)
    throw e
  }
  const all = [...free]
  const waiting: ((r: Reader) => void)[] = []
  return {
    /** One line of text, from a gray picture. */
    read: async (picture: { data: Uint8ClampedArray; width: number; height: number }): Promise<string> => {
      const reader = free.pop() ?? (await new Promise<Reader>((done) => waiting.push(done)))
      try {
        return (await reader.recognize(new Blob([grayPgm(picture.data, picture.width, picture.height)]))).data.text.trim()
      } finally {
        const next = waiting.shift()
        if (next) next(reader)
        else free.push(reader)
      }
    },
    close: () => closeAll(all),
  }
}

/** Gets the reader ready. Safe to call often. */
export function loadOcr(): Promise<Reader> {
  loading ??= newReader().catch((e: unknown) => {
    loading = null // so the next try starts over
    throw e
  })
  return loading
}

/** One line of text. `only`: the characters it can have, when that's known. */
export async function readLine(picture: HTMLCanvasElement, only = ''): Promise<string> {
  const reader = await loadOcr()
  await reader.setParameters({ tessedit_char_whitelist: only })
  // Not the canvas itself: the library would turn it into a PNG, which browsers put off for a second in a hidden tab.
  const { width, height } = picture
  const pixels = picture.getContext('2d')!.getImageData(0, 0, width, height).data
  return (await reader.recognize(new Blob([toPgm(pixels, width, height)]))).data.text.trim()
}

/** Frees the memory. */
export function closeOcr() {
  loading?.then((r) => r.terminate()).catch(() => {})
  loading = null
}
