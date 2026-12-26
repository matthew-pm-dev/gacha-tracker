// Reads the official patch notes from the in-game notice board. Shared by the HoYo games.
import { isoTime, type Notice } from './parse.ts'

/** Readable text from a notice's HTML, which arrives escaped. */
export function noticeText(html: string): string {
  const unescape = (t: string) => t.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&nbsp;', ' ').replaceAll('&amp;', '&')
  return unescape(unescape(html).replace(/<[^>]+>/g, ' ')).replaceAll(/[“”]/g, '"').replace(/\s+/g, ' ')
}

/** "2030/03/01 04:00" with "server time" or "UTC+8", as an ISO time. */
export const noteTime = (time: string, zone: string) => isoTime(time.replaceAll('/', '-'), /server/.test(zone) ? '' : zone)

export const patchNotes = (notices: Notice[], now: number) =>
  notices
    .filter((n) => /^Version .* Update Details$/.test(n.subtitle) && n.start_time)
    .map((n) => ({ id: n.ann_id, ...patchDates(n) }))
    .filter((p) => Date.parse(p.start) <= now)
    .sort((a, b) => Date.parse(b.start) - Date.parse(a.start))[0]

/**
 * A patch goes from maintenance to maintenance, 06:00 in Asia, and opens when it's over, at 11:00.
 * Genshin's board gives such times in any server's time, so only the day is used.
 */
function patchDates(n: Notice): { start: string; end: string } {
  const day = (time: string) => new Date(Date.parse(`${time.replace(' ', 'T')}Z`) + (Number(time.slice(11, 13)) < 12 ? 0 : 86_400_000)).toISOString().slice(0, 10)
  return { start: `${day(n.start_time!)}T11:00:00+08:00`, end: `${day(n.end_time)}T05:59:59+08:00` }
}
