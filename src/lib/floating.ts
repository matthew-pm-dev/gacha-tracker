// A small window that stays on top of other apps ("Document Picture-in-Picture"). It's a window of its own, so nothing
// is drawn inside a game. Chromium only, one at a time, and it only opens from a click. Picking
// what to share counts as one (Chromium's media_stream_manager.cc, MaybeConferTransientActivation).
//
// Pages can't choose where it goes. A new one opens at the bottom right of the monitor the browser is on. After that it
// opens where the user left it, until the tab is closed, and only if the same size is asked for again (Chromium's
// picture_in_picture_bounds_cache.h, December 2026).

interface PictureInPicture {
  requestWindow: (options: { width: number; height: number }) => Promise<Window>
}
const api = () => (globalThis as { documentPictureInPicture?: PictureInPicture }).documentPictureInPicture

export const canFloat = () => !!api()

export class FloatingWindow {
  private win: Window | null = null
  private closed = false
  private opening = false
  private readonly onChange: (box: HTMLElement | null, byUser?: boolean) => void

  /** `onChange`: gets the element to put things in, or null once the window is gone. `byUser`: closed with its own X. */
  constructor(onChange: (box: HTMLElement | null, byUser?: boolean) => void) {
    this.onChange = onChange
  }

  /** Call it from a click. False when the browser didn't allow it. */
  async open(size: { width: number; height: number }): Promise<boolean> {
    if (this.win || this.opening) return true
    this.opening = true
    this.closed = false
    const win = await (api()?.requestWindow(size) ?? Promise.reject(new Error('not supported'))).catch(() => null)
    this.opening = false
    if (!win) return false
    // Closed again while the browser was still opening it.
    if (this.closed) {
      win.close()
      return true
    }
    // The page's styles don't come along by themselves.
    for (const style of document.querySelectorAll('style, link[rel="stylesheet"]')) win.document.head.append(win.document.importNode(style, true))
    // Which game's look the page has (ui/looks/).
    Object.assign(win.document.documentElement.dataset, document.documentElement.dataset)
    win.document.title = 'Overlay'
    win.document.body.className = 'floating'
    const box = win.document.createElement('div')
    win.document.body.append(box)
    win.addEventListener('pagehide', () => {
      if (this.win !== win) return
      this.win = null
      this.onChange(null, true)
    })
    this.win = win
    this.onChange(box)
    return true
  }

  close() {
    this.closed = true
    const { win } = this
    if (!win) return
    this.win = null
    this.onChange(null)
    win.close()
  }
}
