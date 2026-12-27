// What the loadout helper needs to know about a game's gear: artifacts, relics, discs.

export interface GearStat {
  id: string
  /** As the game writes it. HP and HP% have the same label; `percent` tells them apart. */
  label: string
  percent: boolean
}

export interface GearConfig {
  /** In the order of the game's own tabs, with the main stats each can have. */
  slots: { id: string; label: string; mains: string[] }[]
  /** `rolls`: what one roll can give, by the piece's rarity. */
  substats: (GearStat & { rolls: Record<number, number[]> })[]
  /** Substats on a maxed piece. */
  substatCount: number
  /** `max`: the value on a maxed piece, by rarity. */
  mains: (GearStat & { max: Record<number, number> })[]
  /** The highest level, by rarity. Only rarities worth saving are listed. */
  maxLevel: Record<number, number>
  /** How many rolls all substats of a maxed piece have together, at least and at most, by rarity. */
  totalRolls: Record<number, [number, number]>
  /** What the button says that puts a piece on or takes it off: only `own` when the character on screen wears it. */
  wearButton: { own: string; others: string[] }
  /** The list of sets, loaded when it's needed. */
  sets: () => Promise<GearSet[]>
}

/** A set, and what its pieces are called, by slot. */
export interface GearSet {
  name: string
  pieces: Record<string, string>
}
