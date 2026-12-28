// Finds content with one task a week in Genshin's patch notes: new parts of a series the app knows, and new
// series that work the same way. The rules and why: "One task a week" in docs/EVENTS.md.
import type { TaskPart, TaskSeries } from '../../src/games/events/types.ts'

const WEEK = 7 * 86_400_000
/** Any Monday 04:00 on the America server. */
const MONDAY = Date.parse('2026-12-14T04:00:00-05:00')
/** Every part so far had this many. Used until the wiki says. */
const USUAL_TASKS = 6
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X']

/** The reset that starts the week a patch opens in, in server time. */
export function weekOf(patchStart: string): string {
  const reset = MONDAY + Math.floor((Date.parse(patchStart) - MONDAY) / WEEK) * WEEK
  return `${new Date(reset - 5 * 3_600_000).toISOString().slice(0, 19)}-05:00`
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const capital = (s: string) => s[0].toUpperCase() + s.slice(1)

/** The parts of a known series that the notes name and the list doesn't have. */
function newParts(series: TaskSeries, text: string, from: string): TaskPart[] {
  const last = Math.max(...series.parts.map((p) => ROMAN.indexOf(p.name.replace('Part ', ''))))
  // The notes can leave out the first half of a long name.
  const name = `(?:${[series.name, series.cardName].flatMap((n) => (n ? [escape(n)] : [])).join('|')})`
  const named = new Set([...text.matchAll(new RegExp(`${name}: Part ([IVX]+)\\b`, 'g'))].map((m) => ROMAN.indexOf(m[1])))
  return [...named]
    .filter((n) => n > last)
    .sort((a, b) => a - b)
    .map((n) => {
      const reward = new RegExp(`${name}: Part ${ROMAN[n]}" to obtain rewards,? including (?:an? )?([^.]{3,80})\\.`).exec(text)?.[1]
      return { name: `Part ${ROMAN[n]}`, from, tasks: USUAL_TASKS, guess: true, ...(reward && { reward: capital(reward.replace(/\band an? /g, 'and ')) }) }
    })
}

/** "Each week, you can … accept new X": the sentence both series of 7.0 and 7.1 were announced with. */
function newSeries(known: TaskSeries[], text: string, start: string): TaskSeries[] {
  return [...text.matchAll(/Each week, you can [^.]*?\baccept new ([A-Z][\w'-]*(?: [A-Z][\w'-]*)*)/g)].flatMap((m) => {
    // Its name is in quotes shortly before that. The sentence itself can call the tasks something else.
    const quoted = [...text.slice(Math.max(0, m.index - 250), m.index).matchAll(/"([^"]{4,60})"/g)].map((q) => q[1])
    // The sentence has it in the plural, its parts are named in the singular.
    const name = quoted.includes(m[1]) || !quoted.length ? m[1].replace(/([^s])s$/, '$1') : quoted.at(-1)!
    if (known.some((k) => k.name === name)) return []
    return [{ name, start, check: true, parts: [{ name: 'Part I', from: weekOf(start), tasks: USUAL_TASKS, guess: true }] }]
  })
}

/** The list with what the notes of the running patch add. */
export function tasksInNotes(known: TaskSeries[], text: string, patchStart: string): TaskSeries[] {
  const from = weekOf(patchStart)
  const updated = known.map((s) => {
    const parts = newParts(s, text, from)
    return parts.length ? { ...s, parts: [...s.parts, ...parts] } : s
  })
  return [...updated, ...newSeries(updated, text, patchStart)]
}

/** How many tasks each part has, from the table on the wiki's page. Rows for unknown ones count too. */
export function tasksOnWiki(series: TaskSeries, page: string): TaskSeries {
  const heading = page.search(new RegExp(`^==[^=].*${escape(series.name)}==`, 'm'))
  if (heading < 0) return series
  const section = page.slice(heading).split(/\n==[^=]/)[0]
  const parts = series.parts.map((p) => {
    if (!p.guess) return p
    const rows = section.split('!colspan=2|').find((t) => t.split('\n')[0].trim() === p.name)
    const tasks = rows?.split(/\n\|\}/)[0].match(/^\|(\[\[|\{\{Tx)/gm)?.length ?? 0
    // Until the whole part is laid out, there's only what players have seen.
    if (tasks < USUAL_TASKS) return p
    const { guess: _, ...known } = p
    return { ...known, tasks }
  })
  return { ...series, parts }
}

/** What needs a look: series found by their wording alone, until `check` is taken out. */
export const taskProblems = (all: TaskSeries[]) =>
  all.filter((s) => s.check).map((s) => `"${s.name}" (genshin) looks like new content with one task a week, and was added as such. If that's right, take out its \`check\` in genshin-tasks.json and add its wiki \`page\`; if not, remove the entry and its wording from \`newSeries\`.`)
