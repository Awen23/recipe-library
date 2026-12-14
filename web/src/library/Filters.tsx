import { useRef, useState } from 'react'

import { Interest, Verdict } from '../api/generated'
import { interestLabels, verdictLabels } from '../recipes/labels'
import { ChooseMany, ChooseOne } from './Choices'
import styles from './Filters.module.css'
import { optionsOf } from './options'
import { isFiltered, type LibraryParams, NO_FILTERS } from './params'

interface Props {
  params: LibraryParams
  onChange: (changes: Partial<LibraryParams>) => void
}

const INTERESTS = optionsOf(Object.values(Interest), interestLabels)
const VERDICTS = optionsOf(Object.values(Verdict), verdictLabels)
const COOKED = [
  { label: 'Any', value: undefined },
  { label: 'Cooked', value: true },
  { label: 'Not yet', value: false },
]
const STARRED = [
  { label: 'Any', value: undefined },
  { label: 'Starred', value: true },
  { label: 'Not starred', value: false },
]
const INGREDIENTS = [
  { label: 'Any', value: undefined },
  { label: 'Listed', value: true },
  { label: 'Not listed', value: false },
]

/** Everything that narrows the list, folded away until it's wanted. */
export function Filters({ params, onChange }: Props) {
  const filtered = isFiltered(params)
  // Open at first if the URL has filters; after that, the user opens and closes it.
  const [open, setOpen] = useState(filtered)
  const summary = useRef<HTMLElement>(null)
  const unrated = params.rated === false

  return (
    <details
      className={styles.filters}
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
    >
      <summary ref={summary} className={styles.summary}>
        Filters
        {filtered && (
          <span className={styles.on}>: {describe(params).join(' · ')}</span>
        )}
      </summary>
      <div className={styles.body}>
        {unrated ? (
          <p className={styles.hint}>
            Showing recipes not rated yet, so there are no ratings to filter by.
          </p>
        ) : (
          <>
            <ChooseMany
              legend="Interest"
              options={INTERESTS}
              chosen={params.interest}
              onChange={(interest) => onChange({ interest })}
            />
            <ChooseOne
              legend="Cooked"
              options={COOKED}
              chosen={params.cooked}
              // A verdict means it's been cooked, so "not yet" clears them.
              onChange={(cooked) =>
                onChange(
                  cooked === false ? { cooked, verdict: [] } : { cooked },
                )
              }
            />
            {params.cooked !== false && (
              <ChooseMany
                legend="Verdict"
                options={VERDICTS}
                chosen={params.verdict}
                onChange={(verdict) => onChange({ verdict })}
              />
            )}
          </>
        )}
        <ChooseOne
          legend="Starred to make next"
          options={STARRED}
          chosen={params.starred}
          onChange={(starred) => onChange({ starred })}
        />
        <ChooseOne
          legend="Ingredients"
          options={INGREDIENTS}
          chosen={params.has_ingredients}
          onChange={(has_ingredients) => onChange({ has_ingredients })}
        />
        <div className={styles.footer}>
          {!unrated && (
            <p className={styles.hint}>
              Recipes rated “not for me” are hidden unless you choose it.
            </p>
          )}
          <button
            type="button"
            className={styles.clear}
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

/** The filters that are on, for the summary. */
function describe(params: LibraryParams): string[] {
  return [
    ...params.interest.map((interest) => interestLabels[interest]),
    ...(params.cooked === undefined
      ? []
      : [params.cooked ? 'Cooked' : 'Not yet cooked']),
    ...params.verdict.map((verdict) => verdictLabels[verdict]),
    ...(params.starred === undefined
      ? []
      : [params.starred ? 'Starred' : 'Not starred']),
    ...(params.has_ingredients === undefined
      ? []
      : [
          params.has_ingredients
            ? 'Ingredients listed'
            : 'Ingredients not listed',
        ]),
  ]
}
