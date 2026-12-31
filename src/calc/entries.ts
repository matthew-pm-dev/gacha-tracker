import type { Banner, JoinedPart, Pull } from '../db/types'
import type { PullData } from '../games/pulldata'
import type { PullConfig } from '../games/types'
import { bannerType, entriesOf, firstDay } from './pulls'
import { builtInBanner, withEnds } from './session'

// A banner that was gone back to has several entries (see "Several entries for one banner" in
// pulls.ts). They can be merged into one, to keep the history short, and taken apart again.

/**
 * One entry out of several for the same banner, given oldest first, and their pulls as they become.
 * The pulls are numbered on, and each part remembers the pity it started with, so nothing about
 * pity or a 50/50 changes, for this banner or the ones after it.
 */
export function mergeEntries(entries: Banner[], pulls: Pull[], updatedAt: string): { run: Banner; pulls: Pull[] } {
  const [first, ...rest] = entries
  const joined: JoinedPart[] = [...(first.joined ?? [])]
  const from = new Map([[first.id, 0]])
  let total = first.pulls
  for (const e of rest) {
    from.set(e.id, total)
    joined.push({ id: e.id, after: total, startPity: e.startPity, startGuaranteed: e.startGuaranteed, pulledFrom: firstDay(e, pulls), createdAt: e.createdAt })
    for (const j of e.joined ?? []) joined.push({ ...j, after: total + j.after })
    total += e.pulls
  }
  const notes = [...new Set(entries.flatMap((e) => e.note ?? []))].join(' · ')
  return {
    run: { ...first, pulls: total, joined, ...(notes ? { note: notes } : {}), updatedAt },
    pulls: pulls.flatMap((p) => {
      const add = from.get(p.bannerId)
      return add == null ? [] : [{ ...p, bannerId: first.id, n: p.n + add }]
    }),
  }
}

/** The other way: the entries a merged one was made of, with their pulls. Pulls added since belong to the last. */
export function splitEntry(run: Banner, pulls: Pull[], updatedAt: string): { runs: Banner[]; pulls: Pull[] } {
  const { joined = [], ...first } = run
  const ends = [...joined.map((j) => Math.min(j.after, run.pulls)), run.pulls]
  const parts = joined.map((j) => ({ ...j, after: Math.min(j.after, run.pulls) }))
  // A free pull has the number of the counted one before it, so right at a border it goes by when it was logged.
  const partOf = (p: Pull) => parts.filter((j) => p.n > j.after || (p.free && p.n === j.after && p.createdAt >= j.createdAt)).at(-1)
  return {
    runs: [
      { ...first, pulls: ends[0], updatedAt },
      ...parts.map(({ after, ...part }, i): Banner => ({ ...first, note: undefined, ...part, pulls: ends[i + 1] - after, updatedAt })),
    ],
    pulls: pulls
      .filter((p) => p.bannerId === run.id)
      .map((p) => {
        const part = partOf(p)
        return part ? { ...p, bannerId: part.id, n: p.n - part.after } : p
      }),
  }
}

/** Banners the user already shows as one entry that got another one since, by pulling on them again: that one joins the rest by itself. */
export function toJoin(cfg: PullConfig, runs: Banner[]): Banner[][] {
  return splitBanners(cfg, runs).filter(([first]) => first.joined?.length)
}

/**
 * Banners to mention after pulling on a run: its own and the ones sharing its pity, if they're in several entries and
 * were gone back to today. Not the ones the user keeps apart, so it's said once and not after every session.
 */
export function splitAround(cfg: PullConfig, runs: Banner[], run: Banner, keptApart: string[], today: string): Banner[][] {
  const group = (type: string) => bannerType(cfg, type)?.pityGroup ?? type
  return splitBanners(cfg, runs).filter(
    (l) => group(l[0].type) === group(run.type) && !l[0].joined?.length && !keptApart.includes(l[0].id) && (l.at(-1)!.pulledFrom === today || l.some((e) => e.id === run.id)),
  )
}

/** Banners with more than one entry: each one's entries, oldest first. */
export function splitBanners(cfg: PullConfig, runs: Banner[]): Banner[][] {
  return runs.map((r) => entriesOf(cfg, runs, r)).filter((all, i) => all.length > 1 && all[0].id === runs[i].id)
}

/** The ones to offer merging for: the banner is over, and the user hasn't said to keep them apart (by their first entry's id). */
export function mergeOffers(cfg: PullConfig, data: PullData, runs: Banner[], keptApart: string[], today: string): Banner[][] {
  const list = withEnds(cfg, data)
  return splitBanners(cfg, runs).filter(([first]) => {
    const end = builtInBanner(cfg, list, first)?.endDate
    return !!end && end < today && !keptApart.includes(first.id)
  })
}
