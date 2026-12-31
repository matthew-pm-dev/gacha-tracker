// On its own, without imports, because the banner updaters (scripts/banners/, scripts/hi3/) use it too.

/** Art file name for an item, used by every banner of it that has no picture of its own (HI3: the same few come back). */
export const itemArtKey = (name: string) =>
  name.replace(/ł/g, 'l').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

/** Art file name for a banner: type, start date and name, or just the type for the ones that never end. */
export function bannerArtKey(b: { type: string; startDate: string; name: string; featured: string[] }): string {
  if (!b.featured.length) return b.type
  return `${b.type}-${b.startDate}-${itemArtKey(b.name)}`
}

/** Banner types for weapons in the games the banner updater does, for it; a test compares them. */
export const WEAPON_TYPES = new Set(['weapon', 'reverberation', 'collab-cone'])

/** Arknights banner types the app names by their title (BannerType.titled), for the updater; a test compares them. */
export const TITLED = new Set(['joint', 'orient', 'front', 'locating', 'celebration', 'kernel-celebration'])
