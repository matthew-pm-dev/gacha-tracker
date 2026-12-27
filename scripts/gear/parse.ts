import type { GearSet } from '../../src/games/gear/types.ts'

export interface WikiPage {
  title: string
  revisions?: { slots: { main: { content: string } } }[]
}

const SLOTS = ['flower', 'plume', 'sands', 'goblet', 'circlet']

/** The sets, with their pieces' names by slot, from the box on each set's page. Some sets only have a circlet. */
export function setsOf(pages: WikiPage[]): GearSet[] {
  const sets = pages.flatMap((page) => {
    const text = page.revisions?.[0].slots.main.content ?? ''
    if (!/\{\{\s*Artifact Set Infobox/i.test(text)) return []
    const pieces: Record<string, string> = {}
    for (const slot of SLOTS) {
      const name = new RegExp(`^\\|\\s*${slot}\\s*=(.*)$`, 'm').exec(text)?.[1].replace(/&shy;|\u00ad/g, '').replace(/<!--.*?-->/g, '').trim()
      if (!name) continue
      if (/[[\]{}<>|=]/.test(name)) throw new Error(`Odd name on ${page.title}: ${name}`)
      pieces[slot] = name
    }
    if (!Object.keys(pieces).length) throw new Error(`No pieces found on ${page.title}`)
    return [{ name: page.title, pieces }]
  })
  return sets.sort((a, b) => a.name.localeCompare(b.name, 'en'))
}

/** One set per line, so changes are easy to see. */
export const setsJson = (sets: GearSet[]) => `[\n${sets.map((s) => `  ${JSON.stringify(s)}`).join(',\n')}\n]\n`
