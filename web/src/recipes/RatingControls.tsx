import { Interest, type RecipeSummaryResponse, Verdict } from '../api/generated'
import { interestLabels, verdictLabels } from './labels'
import styles from './RatingControls.module.css'
import { useRate } from './useRate'

/** Set a recipe's interest with one tap (tap again to clear), and its verdict
 * once it's been cooked. */
export function RatingControls({ recipe }: { recipe: RecipeSummaryResponse }) {
  const rate = useRate(recipe.id)
  return (
    <div className={styles.rating}>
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
              className={styles[interest]}
              aria-pressed={chosen}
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
          rate.mutate({
            verdict:
              Object.values(Verdict).find((v) => v === event.target.value) ??
              null,
          })
        }
      >
        <option value="">Not cooked yet</option>
        {Object.values(Verdict).map((verdict) => (
          <option key={verdict} value={verdict}>
            Cooked: {verdictLabels[verdict]}
          </option>
        ))}
      </select>
      {rate.isError && (
        <p className={styles.error} role="alert">
          That rating couldn’t be saved.
        </p>
      )}
    </div>
  )
}
