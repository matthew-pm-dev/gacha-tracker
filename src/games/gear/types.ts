// What the loadout helper needs to know about a game's gear: artifacts, relics, discs.

export interface GearStat {
  id: string
  /** As the game writes it. HP and HP% have the same label; `percent` tells them apart. */
  label: string
  /** What players call it, where the full name takes too much room. */
  short?: string
  percent: boolean
}

/** What the game and its players call things, for the texts on the pages. Lower case, as in the middle of a sentence. */
export interface GearWords {
  piece: string
  pieces: string
  /** With "a" or "an". */
  aPiece: string
  character: string
  characters: string
  aCharacter: string
  /** What characters are filtered by: `elements` and `weapons` in the settings. */
  element: string
  weapon: string
  /** What to try when the game's stats can't be seen for another reason than something covering them. A sentence. */
  unseen?: string
}

export interface GearConfig {
  /** Its own look for the Loadouts tab (src/ui/looks/). Without one it looks like the rest of the app. */
  look?: 'genshin'
  /** The Loadouts tab's icon in the sidebar. */
  icon: 'flower' | 'disc' | 'gem'
  words: GearWords
  /** A rarity as the game shows it. */
  rarityLabel: (stars: number) => string
  /** A level as the game shows it. */
  levelLabel: (level: number) => string
  /** All pieces of a set have the same name and one round picture (ZZZ's discs). Then the slot's number tells them apart. */
  numbered?: boolean
  /** A substat shows how often it was upgraded ("+2"), instead of all its rolls. Totals always count every roll. */
  upgradesShown?: boolean
  /** The game doesn't say by name who else wears a piece. */
  wearerHidden?: boolean
  /** In the order of the game's own tabs, with the main stats each can have. */
  slots: { id: string; label: string; /** For narrow places. */ short: string; mains: string[] }[]
  /** `rolls`: what one roll can give, by the piece's rarity. */
  substats: (GearStat & { rolls: Record<number, number[]> })[]
  /** The order of a build's totals, most looked at first. Ones that aren't listed come last. */
  totalsOrder: string[]
  /** Substats on a maxed piece. */
  substatCount: number
  /** `max`: the value on a maxed piece, by rarity. */
  mains: (GearStat & { max: Record<number, number> })[]
  /** The highest level, by rarity. Only rarities worth saving are listed. */
  maxLevel: Record<number, number>
  /** How many rolls all substats of a maxed piece have together, at least and at most, by rarity. */
  totalRolls: Record<number, [number, number]>
  /** What the button says that puts a piece on or takes it off: `own` when the character on screen wears it, `empty` when nothing is in the slot, `other` for the rest. */
  wearButton: { own: string; other: string; empty: string }
  /** The list of sets, loaded when it's needed. */
  sets: () => Promise<GearSet[]>
  /** The game's characters, loaded when they're needed. */
  characters: () => Promise<GearCharacter[]>
  /** The picture for each stat. `ring`: it's shared with another stat, so this one gets a ring around it. */
  statIcons: Record<string, { file: string; ring?: boolean }>
  /** In the order of the game's own filter. */
  elements: string[]
  weapons: string[]
  /** `weapons` are the characters' roles (ZZZ's specialties): what teams are made by, so they're on every portrait and can be filtered by everywhere. */
  roles?: boolean
  /** Characters who can change their element, and have builds for each. */
  adaptive: Record<string, Adaptive>
  /** Characters who stand for the player, who picks one of two: Genshin's Traveler, or whose Pyrois it is in ZZZ. */
  looks: Record<string, Looks>
  /** Characters the player can give a name of their own, so the game doesn't show the one in the list. */
  ownNames: string[]
  /** Where the eyes are in a character's profile art, in pixels from the left and the top of the 1320px high original.
      `usual` fits nearly everyone; the others are listed by name. */
  faces: { usual: [number, number]; others: Record<string, [number, number]> }
  /** The color of the buttons on a character's page, picked from their namecard. Written by the updater. */
  colors: Record<string, string>
  /** For cards that are cut out (ZZZ's Mindscape art): the two colors behind them, dark at the edges and bright in the middle. */
  backdrops?: Record<string, { dark: string; bright: string }>
  /** Whose profile art stays inside the box: it's cut off flat at the top, or what sticks out is too much. Written by the updater. */
  cutOff: string[]
  /** How much was added at the top of whose profile art, in pixels of the file. Written by scripts/art/genshin-tops.py. */
  tops?: Record<string, number>
  /** How far everyone's profile art sticks out, by file name. Written by scripts/art/outlines.py, read by outline.ts. */
  outlines?: Record<string, number[]>
  /** Who sticks out only in part, in pixels on the page: `from` and `until` from the box's left edge, `high` above it. Or who needs
      `room`: more space above the box, when there's no team above it. Set by hand. */
  sticksOut?: Record<string, { from?: number; until?: number; high?: number; room?: number }>
  /** How many characters play together. */
  teamSize: number
  /** Buffs the updater doesn't find, by character: they sort like new ones from that day. Use the first day of the patch. */
  buffs: Record<string, string>
}

export interface Adaptive {
  /** Newest first: with several to choose from, the first one counts. */
  elements: string[]
  /** The day each element came out, for sorting. */
  released: Record<string, string>
  /** Good substats, whichever element. Set by hand: what the game recommends could be for the element they have in the game. */
  goodSubstats: string[]
}

export interface Looks {
  /** Each is the name of their pictures. */
  names: string[]
  /** The small portraits change with the choice too, not only the art on their page. */
  portraits?: boolean
}

/** A set, and what its pieces are called, by slot. */
export interface GearSet {
  name: string
  /** What players call it, for a build's suggested name. The updater guesses it for new sets; changes by hand are kept. */
  short?: string
  pieces: Record<string, string>
  /** The highest rarity its pieces have. */
  stars?: number
  /** The first day of the version it came with. */
  released?: string
  /** Only on sets the player added: the look of its placeholder pictures. */
  style?: string
  /** The color of its art, for single pieces in a build. Written by the updater; changes by hand are kept. */
  color?: string
}

export interface GearCharacter {
  name: string
  /** Their whole name, when the site shows a shorter one on purpose. The wiki's pictures and the game's data go by it. */
  full?: string
  /** Their name on the game's character select, where that's shorter: "Rina" for Alexandrina Sebastiane. For tiles and teams; the banner on their own page has the whole name, on purpose. */
  short?: string
  /** Missing when it can change. */
  element?: string
  /** The name of their own version of that element, with its own icon: Miyabi's Frost counts as Ice. */
  special?: string
  /** This and the stars are missing on announced characters until they're known. */
  weapon?: string
  stars?: number
  /** When they came out. Missing when it isn't known yet. */
  released?: string
  /** When the game last improved them, if it has. */
  buffed?: string
  /** The sets the game recommends and lists first when nothing is filtered, in that order. Missing when it isn't known. */
  recommended?: string[]
  /** Announced for the next patch, not out yet. */
  upcoming?: boolean
}

/** `announced`: the day of HoYoverse's post about them. `art`: the picture on it. */
export type AnnouncedCharacter = GearCharacter & { announced: string; art?: string }
