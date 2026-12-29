/** The list with who's only announced added and marked. Who came out in the meantime isn't upcoming anymore. */
export const withUpcoming = <T extends { name: string }>(released: T[], upcoming: T[]): (T & { upcoming?: boolean })[] => [
  ...released,
  ...upcoming.filter((u) => !released.some((r) => r.name === u.name)).map((u) => ({ ...u, upcoming: true })),
]
