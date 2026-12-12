import { useRef, useState } from 'react'

import { Interest, Verdict } from '../api/generated'
import { interestLabels, verdictLabels } from '../recipes/labels'
import { ChooseMany, ChooseOne } from './Choices'
import { optionsOf } from './options'
import styles from './Filters.module.css'
import { isFiltered, type LibrarySearch, NO_FILTERS } from './search'

interface Props {
  search: LibrarySearch
  onChange: (changes: Partial<LibrarySearch>) => void
}

const INTERESTS = optionsOf(Object.values(Interest), interestLabels)
const VERDICTS = optionsOf(Object.values(Verdict), verdictLabels)

/** Everything that narrows the list, folded away until it's wanted. */
export function Filters({ search, onChange }: Props) {
  const filtered = isFiltered(search)
  // Open at first if the URL has filters; after that, the user opens and closes it.
  const [open, setOpen] = useState(filtered)
  const summary = useRef<HTMLElement>(null)

  return (
    <details
      className={styles.filters}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary ref={summary} className={styles.summary}>
        Filters
        {filtered && (
          <span className={styles.on}>: {describe(search).join(' · ')}</span>
        )}
      </summary>
      <div className={styles.body}>
        {/* An unrated recipe has none of these. */}
        {search.rated !== false && (
          <>
            <ChooseMany
              legend="Interest"
              options={INTERESTS}
              chosen={search.interest}
              onChange={(interest) => onChange({ interest })}
            />
            <ChooseOne
              legend="Cooked"
              options={[
                { label: 'Any', value: undefined },
                { label: 'Cooked', value: true },
                { label: 'Not yet', value: false },
              ]}
              chosen={search.cooked}
              // A verdict means it's been cooked, so "not yet" clears them.
              onChange={(cooked) =>
                onChange(
                  cooked === false ? { cooked, verdict: [] } : { cooked },
                )
              }
            />
            {search.cooked !== false && (
              <ChooseMany
                legend="Verdict"
                options={VERDICTS}
                chosen={search.verdict}
                onChange={(verdict) => onChange({ verdict })}
              />
            )}
          </>
        )}
        <ChooseOne
          legend="Ingredients"
          options={[
            { label: 'Any', value: undefined },
            { label: 'Listed', value: true },
            { label: 'Not listed', value: false },
          ]}
          chosen={search.has_ingredients}
          onChange={(has_ingredients) => onChange({ has_ingredients })}
        />
        <div className={styles.footer}>
          <p className={styles.hint}>
            Recipes rated “not for me” are hidden unless you choose it.
          </p>
          <button
            type="button"
            disabled={!filtered}
            onClick={() => {
              onChange(NO_FILTERS)
              summary.current?.focus()
            }}
          >
            Clear filters
          </button>
        </div>
      </div>
    </details>
  )
}

/** The filters that are on, as the chips name them. */
function describe(search: LibrarySearch): string[] {
  return [
    ...(search.rated === undefined
      ? []
      : [search.rated ? 'Rated' : 'Not rated yet']),
    ...search.interest.map((interest) => interestLabels[interest]),
    ...(search.cooked === undefined
      ? []
      : [search.cooked ? 'Cooked' : 'Not yet cooked']),
    ...search.verdict.map((verdict) => verdictLabels[verdict]),
    ...(search.has_ingredients === undefined
      ? []
      : [
          search.has_ingredients
            ? 'Ingredients listed'
            : 'Ingredients not listed',
        ]),
  ]
}
