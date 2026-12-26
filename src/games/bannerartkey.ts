// On its own, without imports, because the banner updater (scripts/banners/) uses it too.

/** Art file name for a banner: type, start date and name, or just the type for the ones that never end. */
export function bannerArtKey(b: { type: string; startDate: string; name: string; featured: string[] }): string {
  if (!b.featured.length) return b.type
  const name = b.name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  return `${b.type}-${b.startDate}-${name.replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`
}
