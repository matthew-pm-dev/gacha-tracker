import { useEffect } from 'react'
import { setNotice } from './notices'

const isTextField = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || el.matches('textarea, input:not([type=file], [type=checkbox], [type=radio], [type=button])'))

/**
 * Takes a screenshot: picked as a file, or pasted with Ctrl+V anywhere on the page, so a clip doesn't have
 * to be saved first. For every helper that reads the screen, as the alternative to sharing it.
 */
export function ScreenshotButton({ onPicture }: { onPicture: (picture: Blob) => void }) {
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      if (isTextField(e.target)) return
      const picture = [...(e.clipboardData?.files ?? [])].find((f) => f.type.startsWith('image/'))
      e.preventDefault()
      if (picture) onPicture(picture)
      else setNotice("There's no picture on the clipboard to read. Take a screenshot first, then press Ctrl+V.")
    }
    document.addEventListener('paste', paste)
    return () => document.removeEventListener('paste', paste)
  }, [onPicture])
  return (
    <label className="button-like">
      Read a screenshot <span className="paste-hint">(or Ctrl+V)</span>
      <input
        type="file"
        accept="image/*"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = ''
          if (file) onPicture(file)
        }}
      />
    </label>
  )
}
