import { useState } from 'react'

import type {
  PlannedRecipeResponse,
  RecipeSummaryResponse,
} from '../api/generated'
import styles from './PlanToggle.module.css'
import { useChangePlan, usePlan } from './usePlan'

interface Props {
  recipe: RecipeSummaryResponse
  /** How it looks: an icon as small as the star, for the library's cards; short
   * words, for a row of a list; or words that say what a tap does. */
  look: 'icon' | 'row' | 'page'
  /** Whether it says itself when a change couldn't be saved, or the page does. */
  showError?: boolean
}

/** Put a recipe on the plan, or take it off. */
export function PlanToggle({ recipe, look, showError = true }: Props) {
  const plan = usePlan((plan) => plan.find((r) => r.id === recipe.id) ?? null)
  const change = useChangePlan()
  // In a list to add from, a cooked one can be added again.
  const planned = look === 'row' && plan.data?.cooked_at ? null : plan.data
  // On its own page, putting it back undoes taking it off, so one I've shopped for
  // isn't to shop for again. Cards stay shown too long for that to be sure.
  const [takenOff, setTakenOff] = useState<PlannedRecipeResponse>()
  const tap = () => {
    if (planned) {
      change.mutate({ remove: recipe.id })
      setTakenOff(look === 'page' ? planned : undefined)
    } else {
      change.mutate(takenOff ? { restore: takenOff } : { add: recipe })
    }
  }
  return (
    <span className={look === 'icon' ? styles.compact : styles.toggle}>
      {/* Named for what a tap does, which changes, so not a pressed toggle. */}
      <button
        type="button"
        data-planned={look !== 'page' && !!planned}
        // An icon alone, so its words show on hover too.
        title={
          look === 'icon'
            ? planned
              ? 'On the plan (tap to take it off)'
              : 'Add to plan'
            : undefined
        }
        aria-label={
          planned
            ? `On the plan: ${recipe.name}. Take it off`
            : `Add to plan: ${recipe.name}`
        }
        // Until the plan has loaded, it isn't known which this is.
        disabled={plan.isPending}
        onClick={tap}
      >
        {look === 'icon' && <PlanIcon planned={!!planned} />}
        {look === 'row' && (planned ? 'On plan' : 'Add')}
        {look === 'page' && (planned ? 'Take off plan' : 'Add to plan')}
      </button>
      {/* Said once tapped: the button's new name may not be. */}
      <span className="visually-hidden" role="status">
        {change.isIdle
          ? ''
          : `${recipe.name} is ${planned ? 'on' : 'off'} the plan.`}
      </span>
      {showError && change.isError && (
        <span className={styles.error} role="alert">
          That couldn’t be saved.
        </span>
      )}
    </span>
  )
}

/** A "+", or a "✓" once on the plan, drawn the same size so one becomes the
 * other in place: text glyphs differ in size and sit off-centre. */
function PlanIcon({ planned }: { planned: boolean }) {
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 16 16"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={planned ? 'M2.5 8.5 6.5 12.5 13.5 4' : 'M8 2.5v11M2.5 8h11'} />
    </svg>
  )
}
