import { interestLabels, verdictLabels } from '../recipes/labels'
import { ChooseMany, ChooseOne } from './Choices'
import styles from './Filters.module.css'
import { isFiltered, type LibrarySearch } from './search'

interface Props {
  search: LibrarySearch
  onChange: (changes: Partial<LibrarySearch>) => void
}

const CLEARED: Partial<LibrarySearch> = {
  interest: undefined,
  verdict: undefined,
  cooked: undefined,
  has_ingredients: undefined,
  include_not_for_me: undefined,
}

/** Everything that narrows the list, folded away until it's wanted. */
export function Filters({ search, onChange }: Props) {
  const filtered = isFiltered(search)
  return (
    <details className={styles.filters} open={filtered || undefined}>
      <summary className={styles.summary}>
        Filters{filtered && <span className={styles.on}> (on)</span>}
      </summary>
      <div className={styles.body}>
        <ChooseMany
          legend="Interest"
          labels={interestLabels}
          chosen={search.interest ?? []}
          onChange={(interest) =>
            onChange({ interest: interest.length ? interest : undefined })
          }
        />
        <ChooseOne
          legend="Cooked"
          options={[
            { label: 'Any', value: undefined },
            { label: 'Cooked', value: true },
            { label: 'Not yet', value: false },
          ]}
          chosen={search.cooked}
          onChange={(cooked) => onChange({ cooked })}
        />
        <ChooseMany
          legend="Verdict"
          labels={verdictLabels}
          chosen={search.verdict ?? []}
          onChange={(verdict) =>
            onChange({ verdict: verdict.length ? verdict : undefined })
          }
        />
        <ChooseOne
          legend="Ingredients"
          options={[
            { label: 'Any', value: undefined },
            { label: 'Written down', value: true },
            { label: 'Not found', value: false },
          ]}
          chosen={search.has_ingredients}
          onChange={(has_ingredients) => onChange({ has_ingredients })}
        />
        <div className={styles.footer}>
          <label className={styles.check}>
            <input
              type="checkbox"
              checked={search.include_not_for_me ?? false}
              onChange={(event) =>
                onChange({
                  include_not_for_me: event.target.checked || undefined,
                })
              }
            />
            Show recipes that are not for me
          </label>
          {filtered && (
            <button
              type="button"
              className={styles.clear}
              onClick={() => onChange(CLEARED)}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>
    </details>
  )
}
