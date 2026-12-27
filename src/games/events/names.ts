/** Words that don't say what an event is about. */
const EMPTY = new Set(
  'a an the of in and new special limited time limited-time in-game daily weekly monthly season seasons seasonal event events mission missions commission commissions task tasks quest quests challenge challenges bounty bounties reward rewards bonus point points shop phase part'.split(' '),
)

/** "Season commissions": a name that only makes sense with the line below it, which the Overview doesn't have. It needs a `cardName`. */
export const saysNothing = (name: string) => (name.toLowerCase().match(/[\p{L}\p{N}'’-]+/gu) ?? []).every((word) => EMPTY.has(word) || /^\d+$/.test(word))
