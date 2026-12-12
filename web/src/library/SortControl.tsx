import { Sort } from '../api/generated'
import { optionsOf } from './options'
import { oneOf } from './params'
import styles from './SortControl.module.css'

const SORTS = optionsOf(Object.values(Sort), {
  added: 'Recently added',
  name: 'Name',
  interest: 'Interest',
  verdict: 'Verdict',
})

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
          value={sort}
          onChange={(event) =>
            onChange({
              sort: oneOf(Object.values(Sort), event.target.value),
            })
          }
        >
          {SORTS.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <button
        type="button"
        aria-pressed={descending}
        title={
          sort === 'interest' || sort === 'verdict'
            ? 'Unrated recipes stay last'
            : undefined
        }
        onClick={() => onChange({ descending: !descending })}
      >
        <span className="visually-hidden">Reverse order: </span>
        {directionText(sort, descending)}
      </button>
    </div>
  )
}

// The API lists the newest and keenest first, so that's the forward order.
function directionText(sort: Sort, descending: boolean): string {
  switch (sort) {
    case 'added':
      return descending ? 'Oldest first' : 'Newest first'
    case 'name':
      return descending ? 'Z to A' : 'A to Z'
    case 'interest':
      return descending ? 'Least keen first' : 'Keenest first'
    case 'verdict':
      return descending ? 'Least liked first' : 'Favourites first'
  }
}
