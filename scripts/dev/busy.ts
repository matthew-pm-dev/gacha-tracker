// Is a game or another demanding app open? The tests then run on fewer threads (vite.config.ts), so the game doesn't
// stutter. Windows only, and never on GitHub. To see what it finds:
//
//   node scripts/dev/busy.ts
//
// Full speed anyway: set FULL_TESTS=1 for that command.
import { execFileSync } from 'node:child_process'

/** Tests at once while something demanding is open. */
export const LIMITED_WORKERS = 4

/** Other apps count from this much memory. */
const DEMANDING_MB = 1000
/** Count however little memory they use. */
const GAMES = /^(GenshinImpact|YuanShen|StarRail|ZenlessZoneZero|BH3|Endfield|Arknights)$/i
/** Can use a lot of memory without being demanding. */
const IGNORED = /^(brave|chrome|msedge|firefox|opera|vivaldi|claude|discord|slack|code|explorer|node|powershell|WindowsTerminal)$/i

/** `list`: a line per app with a window, its name and memory in MB with a tab between. */
export function findDemanding(list: string): string[] {
  const names = list.split(/\r?\n/).flatMap((line) => {
    const [name, mb] = line.trim().split('\t')
    return name && (GAMES.test(name) || (Number(mb) >= DEMANDING_MB && !IGNORED.test(name))) ? [name] : []
  })
  return [...new Set(names)]
}

export function demandingApps(): string[] {
  if (process.platform !== 'win32' || process.env.CI) return []
  const command = 'Get-Process | Where-Object { $_.MainWindowHandle -ne 0 } | ForEach-Object { "$($_.Name)`t$([int]($_.PrivateMemorySize64 / 1MB))" }'
  try {
    return findDemanding(execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', command], { encoding: 'utf8', timeout: 10_000, windowsHide: true }))
  } catch {
    return ['unknown, the check failed'] // the careful choice
  }
}

/** How many tests may run at once, or undefined for no limit. */
export function testWorkers(): number | undefined {
  if (process.env.FULL_TESTS) return undefined
  const apps = demandingApps()
  if (!apps.length) return undefined
  console.log(`Limited mode, ${LIMITED_WORKERS} tests at once: a demanding app is open (${apps.join(', ')}). FULL_TESTS=1 turns this off.`)
  return LIMITED_WORKERS
}

if (import.meta.main) {
  const apps = demandingApps()
  console.log(apps.length ? `Demanding app open: ${apps.join(', ')}. Tests run in limited mode.` : 'No demanding app open. Tests run at full speed.')
}
