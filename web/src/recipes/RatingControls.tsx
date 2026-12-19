import type { ReactNode } from 'react'

import { Interest, type RecipeSummaryResponse, Verdict } from '../api/generated'
import { oneOf } from '../library/params'
import { interestLabels, verdictLabels } from './labels'
import styles from './RatingControls.module.css'
import { useRate } from './useRate'

interface Props {
  recipe: Pick<
    RecipeSummaryResponse,
    'id' | 'name' | 'interest' | 'verdict' | 'starred'
  >
  className?: string
  /** Called when a verdict is chosen, not when it's cleared. */
  onCooked?: () => void
  /** More buttons, beside the verdict. */
  children?: ReactNode
}

/** Set a recipe's interest with one tap (tap again to clear), its verdict once
 * it's been cooked, and a star to make it next. */
export function RatingControls({
  recipe,
  className,
  onCooked,
  children,
}: Props) {
  const rate = useRate(recipe.id)
  return (
    <div className={[styles.rating, className].filter(Boolean).join(' ')}>
      <div
        className={styles.interest}
        role="group"
        aria-label={`Interest in ${recipe.name}`}
      >
        {Object.values(Interest).map((interest) => {
          const chosen = recipe.interest === interest
          return (
            <button
              key={interest}
              type="button"
              data-interest={interest}
              aria-pressed={chosen}
              title={
                interest === 'not_for_me'
                  ? 'Hides it from the library'
                  : undefined
              }
              onClick={() =>
                rate.mutate({ interest: chosen ? null : interest })
              }
            >
              {interestLabels[interest]}
            </button>
          )
        })}
      </div>
      <div className={styles.cooked}>
        <select
          className={styles.verdict}
          aria-label={`Verdict on ${recipe.name}`}
          value={recipe.verdict ?? ''}
          onChange={(event) => {
            const verdict = oneOf(Object.values(Verdict), event.target.value)
            rate.mutate({ verdict: verdict ?? null })
            if (verdict) onCooked?.()
          }}
        >
          <option value="">Cooked it?</option>
          {Object.values(Verdict).map((verdict) => (
            <option key={verdict} value={verdict}>
              Cooked: {verdictLabels[verdict]}
            </option>
          ))}
        </select>
        <button
          type="button"
          className={styles.star}
          aria-label={`Star ${recipe.name}`}
          aria-pressed={recipe.starred}
          title="To make next"
          onClick={() => rate.mutate({ starred: !recipe.starred })}
        >
          {recipe.starred ? '★' : '☆'}
        </button>
        {children}
      </div>
      {rate.isError && (
        <p className={styles.error} role="alert">
          That couldn’t be saved.
        </p>
      )}
      {/* Said, not shown: the faded card shows it, and a line would move the
          buttons on the cards beside it. */}
      <p className="visually-hidden" role="status">
        {recipe.interest === 'not_for_me'
          ? `${recipe.name} is hidden from the library from now on.`
          : ''}
      </p>
    </div>
  )
}
