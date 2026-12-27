// Reading text from pictures, on the user's own device (Tesseract). The library's files (about 7 MB)
// come from the app's own site, the first time something needs reading.
import dataUrl from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url'
import coreUrl from 'tesseract.js-core/tesseract-core-simd-lstm.wasm.js?url'
import type { Worker as Reader } from 'tesseract.js'
import workerUrl from 'tesseract.js/dist/worker.min.js?url'
import { toPgm } from './pgm'

const full = (url: string) => new URL(url, document.baseURI).href

let loading: Promise<Reader> | null = null

/** Gets the reader ready. Safe to call often. */
export function loadOcr(): Promise<Reader> {
  loading ??= (async () => {
    const { createWorker, PSM } = await import('tesseract.js')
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
  })().catch((e: unknown) => {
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
