import type { Sort } from '../api/generated'
import { levels, sortLabels } from '../recipes/labels'
import styles from './SortControl.module.css'

interface Props {
  sort: Sort
  descending: boolean
  onChange: (changes: { sort?: Sort; descending?: boolean }) => void
}

/** What the list is sorted by, and which way. */
export function SortControl({ sort, descending, onChange }: Props) {
  return (
    <div className={styles.sort}>
      <label>
        Sort by{' '}
        <select
          className={styles.select}
          value={sort}
          onChange={(event) =>
            onChange({
              sort: levels(sortLabels).find((s) => s === event.target.value),
            })
          }
        >
          {levels(sortLabels).map((level) => (
            <option key={level} value={level}>
              {sortLabels[level]}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        className={styles.direction}
        onClick={() => onChange({ descending: !descending || undefined })}
      >
        {directionText(sort, descending)}
        <span className="visually-hidden"> (click to reverse)</span>
      </button>
    </div>
  )
}

// Ratings are listed keenest first, so "ascending" reads as most keen first.
function directionText(sort: Sort, descending: boolean): string {
  if (sort === 'name') return descending ? 'Z to A' : 'A to Z'
  return descending ? 'Least keen first' : 'Keenest first'
}
