import type { AnnouncedCharacter, GearCharacter, GearConfig, GearSet } from './types.ts'
import colors from './genshin-colors.json' with { type: 'json' }
import cutOff from './genshin-cutoff.json' with { type: 'json' }
import outlines from './genshin-outlines.json' with { type: 'json' }
import tops from './genshin-tops.json' with { type: 'json' }
import { withUpcoming } from './upcoming.ts'

/** For trying custom sets without one that isn't out: the dev server doesn't know the set named in `.env.local`. */
// Written out as `import.meta.env`, or Vite doesn't fill it in. The updater runs this without Vite.
const env = (import.meta as { env?: Record<string, string | undefined> }).env
const HIDDEN = env?.MODE === 'development' ? env.VITE_HIDE_SET : undefined

const PERCENT_MAINS = ['hp%', 'atk%', 'def%', 'em']

// Roll values: the game's own data, from Genshin Optimizer (libs/gi/stats/Data/Artifacts). Main stats: the wiki's Artifact/Scaling.
// The sets, characters and pictures are written by scripts/gear/update.ts.
export const genshinGear: GearConfig = {
  look: 'genshin',
  icon: 'flower',
  words: { piece: 'artifact', pieces: 'artifacts', aPiece: 'an artifact', character: 'character', characters: 'characters', aCharacter: 'a character', element: 'element', weapon: 'weapon' },
  rarityLabel: (stars) => '★'.repeat(stars),
  levelLabel: (level) => `+${level}`,
  slots: [
    { id: 'flower', label: 'Flower of Life', short: 'Flower', mains: ['hp'] },
    { id: 'plume', label: 'Plume of Death', short: 'Plume', mains: ['atk'] },
    { id: 'sands', label: 'Sands of Eon', short: 'Sands', mains: [...PERCENT_MAINS, 'er'] },
    { id: 'goblet', label: 'Goblet of Eonothem', short: 'Goblet', mains: [...PERCENT_MAINS, 'pyro', 'hydro', 'electro', 'cryo', 'anemo', 'geo', 'dendro', 'physical'] },
    { id: 'circlet', label: 'Circlet of Logos', short: 'Circlet', mains: [...PERCENT_MAINS, 'cr', 'cd', 'heal'] },
  ],
  substats: [
    { id: 'hp', label: 'HP', percent: false, rolls: { 5: [209.13, 239, 268.88, 298.75], 4: [167.3, 191.2, 215.1, 239] } },
    { id: 'atk', label: 'ATK', percent: false, rolls: { 5: [13.62, 15.56, 17.51, 19.45], 4: [10.89, 12.45, 14, 15.56] } },
    { id: 'def', label: 'DEF', percent: false, rolls: { 5: [16.2, 18.52, 20.83, 23.15], 4: [12.96, 14.82, 16.67, 18.52] } },
    { id: 'hp%', label: 'HP', percent: true, rolls: { 5: [4.08, 4.66, 5.25, 5.83], 4: [3.26, 3.73, 4.2, 4.66] } },
    { id: 'atk%', label: 'ATK', percent: true, rolls: { 5: [4.08, 4.66, 5.25, 5.83], 4: [3.26, 3.73, 4.2, 4.66] } },
    { id: 'def%', label: 'DEF', percent: true, rolls: { 5: [5.1, 5.83, 6.56, 7.29], 4: [4.08, 4.66, 5.25, 5.83] } },
    { id: 'em', label: 'Elemental Mastery', short: 'EM', percent: false, rolls: { 5: [16.32, 18.65, 20.98, 23.31], 4: [13.06, 14.92, 16.79, 18.65] } },
    { id: 'er', label: 'Energy Recharge', short: 'ER', percent: true, rolls: { 5: [4.53, 5.18, 5.83, 6.48], 4: [3.63, 4.14, 4.66, 5.18] } },
    { id: 'cr', label: 'CRIT Rate', percent: true, rolls: { 5: [2.72, 3.11, 3.5, 3.89], 4: [2.18, 2.49, 2.8, 3.11] } },
    { id: 'cd', label: 'CRIT DMG', percent: true, rolls: { 5: [5.44, 6.22, 6.99, 7.77], 4: [4.35, 4.97, 5.6, 6.22] } },
  ],
  totalsOrder: ['cr', 'cd', 'atk%', 'hp%', 'def%', 'em', 'er'],
  substatCount: 4,
  teamSize: 4,
  // Moved by hand: Vodyanitsa floats upside down, the others stand further to one side. Danica carries her
  // name on her tray: her picture was edited for that, without the teapot and cup (scripts/art/genshin-profiles.py).
  faces: { usual: [1223, 431], others: { Mitya: [940, 431], Valeriy: [986, 470], Vodyanitsa: [1800, 715], Anastasya: [1087, 431], 'Yae Miko': [1430, 431], Danica: [941, 386] } },
  colors,
  cutOff,
  tops,
  outlines,
  // Hair, hats and ornaments stick out, and these stay in: an arm or hand (Chongyun, Cyno, Odette, Tartaglia), a weapon (Candace, Clorinde,
  // Collei), hair or flames that go on to the right (Iansan, Kinich, Mavuika), the rings around Yelan's hand. Sethos' hair may go a bit further than usual.
  // With more room: what's over 58px high would reach the page's tabs.
  sticksOut: {
    Aloy: { room: 21 }, Kachina: { room: 20 }, Navia: { room: 7 }, 'Raiden Shogun': { room: 16 },
    Candace: { until: 125 }, Chongyun: { from: 62, until: 160 }, Clorinde: { until: 100, room: 18 }, Collei: { until: 130 }, Cyno: { until: 112 }, Iansan: { until: 160, room: 19 }, Kinich: { until: 112 },
    Mavuika: { until: 108 }, Odette: { from: 45, until: 160 }, Sethos: { until: 250 }, Tartaglia: { until: 117 }, Yelan: { from: 168, until: 218, high: 20 },
  },
  mains: [
    { id: 'hp', label: 'HP', percent: false, max: { 5: 4780, 4: 3571 } },
    { id: 'atk', label: 'ATK', percent: false, max: { 5: 311, 4: 232 } },
    { id: 'hp%', label: 'HP', percent: true, max: { 5: 46.6, 4: 34.8 } },
    { id: 'atk%', label: 'ATK', percent: true, max: { 5: 46.6, 4: 34.8 } },
    { id: 'def%', label: 'DEF', percent: true, max: { 5: 58.3, 4: 43.5 } },
    { id: 'em', label: 'Elemental Mastery', percent: false, max: { 5: 187, 4: 139 } },
    { id: 'er', label: 'Energy Recharge', percent: true, max: { 5: 51.8, 4: 38.7 } },
    { id: 'cr', label: 'CRIT Rate', percent: true, max: { 5: 31.1, 4: 23.2 } },
    { id: 'cd', label: 'CRIT DMG', percent: true, max: { 5: 62.2, 4: 46.4 } },
    { id: 'heal', label: 'Healing Bonus', percent: true, max: { 5: 35.9, 4: 26.8 } },
    ...['Pyro', 'Hydro', 'Electro', 'Cryo', 'Anemo', 'Geo', 'Dendro'].map((e) => ({ id: e.toLowerCase(), label: `${e} DMG Bonus`, percent: true, max: { 5: 46.6, 4: 34.8 } })),
    { id: 'physical', label: 'Physical DMG Bonus', percent: true, max: { 5: 58.3, 4: 43.5 } },
  ],
  maxLevel: { 5: 20, 4: 16 },
  // A 5★ starts with 3 or 4 and gets 5 more, a 4★ starts with 2 or 3 and gets 4 more.
  totalRolls: { 5: [8, 9], 4: [6, 7] },
  wearButton: { own: 'Remove', other: 'Switch', empty: 'Equip' },
  sets: () => import('./genshin-sets.json').then((m) => (m.default as unknown as GearSet[]).filter((s) => s.name !== HIDDEN)),
  characters: async () => {
    const [out, announced] = await Promise.all([import('./genshin-characters.json'), import('./genshin-announced.json')])
    return withUpcoming<GearCharacter>(out.default as GearCharacter[], announced.default as AnnouncedCharacter[])
  },
  elements: ['Pyro', 'Hydro', 'Anemo', 'Electro', 'Dendro', 'Cryo', 'Geo'],
  weapons: ['Sword', 'Claymore', 'Polearm', 'Bow', 'Catalyst'],
  statIcons: {
    ...Object.fromEntries(['pyro', 'hydro', 'electro', 'cryo', 'anemo', 'geo', 'dendro', 'physical'].map((e) => [e, { file: `stat-${e}` }])),
    hp: { file: 'stat-health' }, 'hp%': { file: 'stat-health' },
    atk: { file: 'stat-attack' }, 'atk%': { file: 'stat-attack' },
    def: { file: 'stat-defense' }, 'def%': { file: 'stat-defense' },
    em: { file: 'stat-elemental-mastery' }, er: { file: 'stat-energy-recharge' }, heal: { file: 'stat-healing' },
    cr: { file: 'stat-critical-hit' }, cd: { file: 'stat-critical-hit', ring: true },
  },
  // In the order they got them, the last one first. Which are any good changes; the newest usually is.
  adaptive: {
    Traveler: {
      elements: ['Cryo', 'Pyro', 'Hydro', 'Dendro', 'Electro', 'Geo', 'Anemo'],
      released: { Cryo: '2026-08-12', Pyro: '2025-01-01', Hydro: '2023-08-16', Dendro: '2022-08-24', Electro: '2021-07-21', Geo: '2020-09-28', Anemo: '2020-09-28' },
      // Right for Cryo and Pyro, the ones people play. The others may want something else.
      goodSubstats: ['atk%', 'cr', 'cd'],
    },
  },
  looks: { Traveler: { names: ['Aether', 'Lumine'], portraits: true } },
  ownNames: ['Traveler', 'Wanderer'],
  buffs: {},
}
