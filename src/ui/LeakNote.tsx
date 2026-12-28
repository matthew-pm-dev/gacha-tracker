import { useEffect, useState } from 'react'
import { canShareScreen, leaksHere } from '../lib/screen'

/** Before sharing, on a version of Windows that gets slower from sharing a window (`windowSharingLeaks`). */
export function LeakNote() {
  const [leaks, setLeaks] = useState(false)
  useEffect(() => void leaksHere.then(setLeaks), [])
  if (!leaks || !canShareScreen()) return null
  return (
    <p className="hint">
      On this version of Windows, pick <b>Entire screen</b> when the browser asks, with the game in fullscreen or borderless. Sharing only the game's window makes the Start menu and Alt+Tab slower and slower,
      because of a Windows bug that's fixed in Windows 11 24H2.
    </p>
  )
}
