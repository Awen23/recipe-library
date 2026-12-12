import { Interest, type RecipeSummaryResponse, Verdict } from '../api/generated'
import { oneOf } from '../library/params'
import { interestLabels, verdictLabels } from './labels'
import styles from './RatingControls.module.css'
import { useRate } from './useRate'

interface Props {
  recipe: Pick<RecipeSummaryResponse, 'id' | 'name' | 'interest' | 'verdict'>
  className?: string
}

/** Set a recipe's interest with one tap (tap again to clear), and its verdict
 * once it's been cooked. */
export function RatingControls({ recipe, className }: Props) {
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
      <select
        className={styles.verdict}
        aria-label={`Verdict on ${recipe.name}`}
        value={recipe.verdict ?? ''}
        onChange={(event) =>
          rate.mutate({
            verdict: oneOf(Object.values(Verdict), event.target.value) ?? null,
          })
        }
      >
        <option value="">Cooked it?</option>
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
