import type { CatalogItem } from '../games/types'
import { formatMoney } from '../lib/money'

/** Warns that a new item looks like one already in the list, offering to use the existing one. */
export function SimilarItemsWarning({
  matches,
  onUse,
}: {
  matches: CatalogItem[]
  onUse?: (item: CatalogItem) => void
}) {
  if (!matches.length) return null
  return (
    <div className="similar" role="status">
      <span>
        {matches.length === 1 ? 'This looks like an item already in the list:' : 'These items already in the list look similar:'}
      </span>
      {matches.slice(0, 3).map((m) => (
        <span key={m.id} className="similar-item">
          <b>{m.name}</b> · {formatMoney(m.price)}
          {onUse && (
            <button type="button" className="link" onClick={() => onUse(m)}>
              Use this instead
            </button>
          )}
        </span>
      ))}
    </div>
  )
}

export function confirmDuplicate(matches: CatalogItem[]): boolean {
  if (!matches.length) return true
  return confirm(
    `"${matches[0].name}" is already in the item list and looks the same.\n\nAdd a new item anyway?`,
  )
}
