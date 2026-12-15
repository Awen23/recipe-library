import type { RecipeSummaryResponse } from '../api/generated'
import styles from './PlanToggle.module.css'
import { useChangePlan, usePlan } from './usePlan'

interface Props {
  recipe: RecipeSummaryResponse
  className?: string
  /** A "+" (or "✓" once on the plan) as small as the star, for cards. */
  compact?: boolean
  /** Whether it says itself when a change couldn't be saved, or the page does. */
  showError?: boolean
}

/** Put a recipe on the plan, or take it off. */
export function PlanToggle({
  recipe,
  className,
  compact,
  showError = true,
}: Props) {
  const planned = usePlan((plan) => plan.some((r) => r.id === recipe.id))
  const change = useChangePlan()
  const onPlan = !!planned.data
  return (
    <span
      className={[compact ? styles.compact : styles.toggle, className]
        .filter(Boolean)
        .join(' ')}
    >
      {/* Named for what a tap does, which changes, so not a pressed toggle. */}
      <button
        type="button"
        data-planned={onPlan}
        // An icon alone, so its words show on hover too.
        title={
          compact
            ? onPlan
              ? 'On the plan (tap to take it off)'
              : 'Add to plan'
            : undefined
        }
        aria-label={
          onPlan
            ? `On the plan: ${recipe.name}. Take it off`
            : `Add to plan: ${recipe.name}`
        }
        // Until the plan has loaded, it isn't known which this is.
        disabled={planned.isPending}
        onClick={() =>
          change.mutate(onPlan ? { remove: recipe.id } : { add: recipe })
        }
      >
        {compact ? (
          <span aria-hidden>{onPlan ? '✓' : '+'}</span>
        ) : onPlan ? (
          <>
            <span aria-hidden>✓ </span>On the plan
          </>
        ) : (
          'Add to plan'
        )}
      </button>
      {/* Said once tapped: the button's new name may not be. */}
      <span className="visually-hidden" role="status">
        {change.isIdle
          ? ''
          : `${recipe.name} is ${onPlan ? 'on' : 'off'} the plan.`}
      </span>
      {showError && change.isError && (
        <span className={styles.error} role="alert">
          That couldn’t be saved.
        </span>
      )}
    </span>
  )
}
