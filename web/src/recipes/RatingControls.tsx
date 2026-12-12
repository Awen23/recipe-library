import { Interest, type RecipeSummaryResponse, Verdict } from '../api/generated'
import { interestLabels, verdictLabels } from './labels'
import styles from './RatingControls.module.css'
import { useRate } from './useRate'

type Rated = Pick<RecipeSummaryResponse, 'id' | 'name' | 'interest' | 'verdict'>

interface Props {
  recipe: Rated
  className?: string
}

/** Set a recipe's interest with one tap (tap again to clear), and its verdict
 * once it's been cooked. */
export function RatingControls({ recipe, className = '' }: Props) {
  const rate = useRate(recipe.id)
  return (
    <div className={`${styles.rating} ${className}`}>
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
      <select
        className={styles.verdict}
        aria-label={`Verdict on ${recipe.name}`}
        value={recipe.verdict ?? ''}
        onChange={(event) =>
          rate.mutate({ verdict: toVerdict(event.target.value) })
        }
      >
        <option value="">Cooked it?</option>
        {Object.values(Verdict).map((verdict) => (
          <option key={verdict} value={verdict}>
            Cooked: {verdictLabels[verdict]}
          </option>
        ))}
      </select>
      <p className={rate.isError ? styles.error : styles.note} role="status">
        {rate.isError
          ? 'That rating couldn’t be saved.'
          : recipe.interest === 'not_for_me'
            ? 'Hidden from the library from now on.'
            : ''}
      </p>
    </div>
  )
}

function toVerdict(value: string): Verdict | null {
  return Object.values(Verdict).find((verdict) => verdict === value) ?? null
}
