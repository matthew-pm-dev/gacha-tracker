// An update of the site removes the old files. A page that was open since before it still asks for those when it needs
// another part of the app, and fails. Reloading gets the new version.

const script = (page: Document) => page.querySelector('script[type="module"][src]')?.getAttribute('src')

/** Reloads the page when a part of the app can't be loaded because there's a newer version. Not when offline, for example. */
export function reloadWhenOutdated() {
  window.addEventListener('vite:preloadError', () => {
    void (async () => {
      const r = await fetch(document.baseURI.split('#')[0], { cache: 'no-store' })
      if (!r.ok) return
      const latest = script(new DOMParser().parseFromString(await r.text(), 'text/html'))
      if (latest && latest !== script(document)) location.reload()
    })().catch(() => {}) // offline: the error is shown where it happened
  })
}
