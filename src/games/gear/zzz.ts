import type { AnnouncedCharacter, GearCharacter, GearConfig, GearSet } from './types.ts'
import { withUpcoming } from './upcoming.ts'
import backdrops from './zzz-backdrops.json' with { type: 'json' }
import cutOff from './zzz-cutoff.json' with { type: 'json' }
import outlines from './zzz-outlines.json' with { type: 'json' }

const SLOTS = ['1', '2', '3', '4', '5', '6']
const PERCENT_MAINS = ['hp%', 'atk%', 'def%']
const ATTRIBUTES = ['Physical', 'Fire', 'Ice', 'Electric', 'Ether', 'Wind']
const S = 4 // as in the pull tracker's settings

// The plan and what's known is in docs/LOADOUTS-ZZZ.md. Values: the wiki and Genshin Optimizer's ZZZ part.
// Only S discs are worth saving, so the others have no values here. The sets, agents and pictures are written by scripts/gear/update.ts.
export const zzzGear: GearConfig = {
  icon: 'disc',
  words: { piece: 'disc', pieces: 'discs', aPiece: 'a disc', character: 'agent', characters: 'agents', aCharacter: 'an agent', element: 'attribute', weapon: 'specialty', unseen: "If the game asks whether to switch, answer that first." },
  rarityLabel: (stars) => `${['', '', 'B', 'A', 'S', 'I'][stars]}-Rank`,
  levelLabel: (level) => `Lv. ${level}`,
  numbered: true,
  upgradesShown: true,
  wearerHidden: true,
  slots: [
    { id: '1', label: 'Disc 1', short: '1', mains: ['hp'] },
    { id: '2', label: 'Disc 2', short: '2', mains: ['atk'] },
    { id: '3', label: 'Disc 3', short: '3', mains: ['def'] },
    { id: '4', label: 'Disc 4', short: '4', mains: [...PERCENT_MAINS, 'cr', 'cd', 'ap'] },
    { id: '5', label: 'Disc 5', short: '5', mains: [...PERCENT_MAINS, 'pen%', ...ATTRIBUTES.map((a) => a.toLowerCase())] },
    { id: '6', label: 'Disc 6', short: '6', mains: [...PERCENT_MAINS, 'am', 'impact', 'er'] },
  ],
  // Every roll gives the same.
  substats: [
    { id: 'hp', label: 'HP', percent: false, rolls: { [S]: [112] } },
    { id: 'atk', label: 'ATK', percent: false, rolls: { [S]: [19] } },
    { id: 'def', label: 'DEF', percent: false, rolls: { [S]: [15] } },
    { id: 'hp%', label: 'HP', percent: true, rolls: { [S]: [3] } },
    { id: 'atk%', label: 'ATK', percent: true, rolls: { [S]: [3] } },
    { id: 'def%', label: 'DEF', percent: true, rolls: { [S]: [4.8] } },
    { id: 'pen', label: 'PEN', percent: false, rolls: { [S]: [9] } },
    { id: 'ap', label: 'Anomaly Proficiency', short: 'AP', percent: false, rolls: { [S]: [9] } },
    { id: 'cr', label: 'CRIT Rate', percent: true, rolls: { [S]: [2.4] } },
    { id: 'cd', label: 'CRIT DMG', percent: true, rolls: { [S]: [4.8] } },
  ],
  totalsOrder: ['cr', 'cd', 'atk%', 'ap', 'hp%', 'def%', 'pen'],
  substatCount: 4,
  teamSize: 3,
  mains: [
    { id: 'hp', label: 'HP', percent: false, max: { [S]: 2200 } },
    { id: 'atk', label: 'ATK', percent: false, max: { [S]: 316 } },
    { id: 'def', label: 'DEF', percent: false, max: { [S]: 184 } },
    { id: 'hp%', label: 'HP', percent: true, max: { [S]: 30 } },
    { id: 'atk%', label: 'ATK', percent: true, max: { [S]: 30 } },
    { id: 'def%', label: 'DEF', percent: true, max: { [S]: 48 } },
    { id: 'cr', label: 'CRIT Rate', percent: true, max: { [S]: 24 } },
    { id: 'cd', label: 'CRIT DMG', percent: true, max: { [S]: 48 } },
    { id: 'ap', label: 'Anomaly Proficiency', short: 'AP', percent: false, max: { [S]: 92 } },
    { id: 'am', label: 'Anomaly Mastery', percent: true, max: { [S]: 30 } },
    { id: 'pen%', label: 'PEN Ratio', percent: true, max: { [S]: 24 } },
    { id: 'impact', label: 'Impact', percent: true, max: { [S]: 18 } },
    { id: 'er', label: 'Energy Regen', percent: true, max: { [S]: 60 } },
    ...ATTRIBUTES.map((a) => ({ id: a.toLowerCase(), label: `${a} DMG Bonus`, percent: true, max: { [S]: 30 } })),
  ],
  maxLevel: { [S]: 15 },
  // Starts with 3 or 4 and gets 5 more.
  totalRolls: { [S]: [8, 9] },
  wearButton: { own: 'Remove', other: 'Replace', empty: 'Equip' },
  // All six discs have the set's name.
  sets: () => import('./zzz-sets.json').then((m) => (m.default as Omit<GearSet, 'pieces'>[]).map((s) => ({ ...s, pieces: Object.fromEntries(SLOTS.map((slot) => [slot, s.name])) }))),
  characters: async () => {
    const [list, recommended, announced] = await Promise.all([import('./zzz-characters.json'), import('./zzz-recommended.json'), import('./zzz-announced.json')])
    const sets = recommended.default.agents as Record<string, string[]>
    const out = (list.default as GearCharacter[]).map((c) => (sets[c.name] ? { ...c, recommended: sets[c.name] } : c))
    return withUpcoming<GearCharacter>(out, announced.default as AnnouncedCharacter[])
  },
  // Lumiflux is Remielle's own and counts as no other; there are no discs for it.
  elements: [...ATTRIBUTES, 'Lumiflux'],
  weapons: ['Attack', 'Stun', 'Anomaly', 'Support', 'Defense', 'Rupture', 'Armorer'],
  roles: true,
  statIcons: {
    ...Object.fromEntries(ATTRIBUTES.map((a) => [a.toLowerCase(), { file: a }])),
    hp: { file: 'stat-hp' }, 'hp%': { file: 'stat-hp' },
    atk: { file: 'stat-atk' }, 'atk%': { file: 'stat-atk' },
    def: { file: 'stat-def' }, 'def%': { file: 'stat-def' },
    pen: { file: 'stat-pen' }, 'pen%': { file: 'stat-pen-ratio' },
    ap: { file: 'stat-anomaly-proficiency' }, am: { file: 'stat-anomaly-mastery' },
    cr: { file: 'stat-crit-rate' }, cd: { file: 'stat-crit-dmg' },
    impact: { file: 'stat-impact' }, er: { file: 'stat-energy-regen' },
  },
  // The art at the top of an agent's page and the colors with it are made by scripts/art/agent-art.py, with every face already in its place.
  faces: { usual: [0, 0], others: {} },
  colors: Object.fromEntries(Object.entries(backdrops).map(([name, c]) => [name, c.button])),
  backdrops,
  cutOff,
  outlines,
  adaptive: {},
  // The player's stand-in. In the game their small portrait is the same for both.
  looks: { Pyrois: { names: ['Belle', 'Wise'] } },
  ownNames: [],
  buffs: {},
}
