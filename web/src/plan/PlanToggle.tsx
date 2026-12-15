import type { RecipeSummaryResponse } from '../api/generated'
import styles from './PlanToggle.module.css'
import { useChangePlan, usePlan } from './usePlan'

interface Props {
  recipe: RecipeSummaryResponse
  className?: string
}

/** Put a recipe on the plan, or take it off. */
export function PlanToggle({ recipe, className }: Props) {
  const planned = usePlan((plan) => plan.some((r) => r.id === recipe.id))
  const change = useChangePlan()
  const onPlan = !!planned.data
  const text = onPlan ? '✓ On the plan' : 'Add to plan'
  return (
    <span className={[styles.toggle, className].filter(Boolean).join(' ')}>
      <button
        type="button"
        aria-label={`${text}: ${recipe.name}`}
        aria-pressed={onPlan}
        // Until the plan has loaded, it isn't known which this is.
        disabled={planned.isPending}
        onClick={() =>
          change.mutate(onPlan ? { remove: recipe.id } : { add: recipe })
        }
      >
        {text}
      </button>
      {change.isError && (
        <span className={styles.error} role="alert">
          That couldn’t be saved.
        </span>
      )}
    </span>
  )
}
