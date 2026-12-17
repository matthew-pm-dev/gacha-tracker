import type { PullConfig, PullKind } from '../games/types'

/**
 * A small grey marker after a pulled item's name when it's the other kind than the banner's:
 * a sword for a weapon on a character banner, a figure for a character on a weapon banner.
 */
export function KindMark({ kind, cfg, bannerKind }: { kind: PullKind; cfg: PullConfig; bannerKind: PullKind | undefined }) {
  if (!bannerKind || kind === bannerKind) return null
  return (
    <svg className="kind-mark" viewBox="0 0 16 16" aria-label={cfg.kinds[kind].name} role="img">
      <title>{cfg.kinds[kind].name}</title>
      {kind === 'weapon' ? (
        <path d="M13.5 1.5 14.5 2.5 7 10l1.5 1.5-1 1-1.5-1.5-2 2 .8.8-1 1L1.5 13l1-1 .8.8 2-2L3.8 9.3l1-1L6.3 9.8Z" />
      ) : (
        <>
          <circle cx="8" cy="4.5" r="2.8" />
          <path d="M2.5 14.5c0-3.2 2.5-5.5 5.5-5.5s5.5 2.3 5.5 5.5Z" />
        </>
      )}
    </svg>
  )
}
