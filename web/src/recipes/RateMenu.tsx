import { Interest, type RecipeSummaryResponse, Verdict } from '../api/generated'
import { ActionMenu } from './ActionMenu'
import { interestLabels, verdictLabels } from './labels'
import styles from './RatingControls.module.css'
import { useRate } from './useRate'

interface Props {
  recipe: Pick<RecipeSummaryResponse, 'id' | 'name' | 'interest' | 'verdict'>
  disabled?: boolean
}

/** What I think of a recipe, in one menu: whether I'd cook it, or what I thought
 * once I had. It shows the verdict when there is one. */
export function RateMenu({ recipe, disabled }: Props) {
  const rate = useRate(recipe.id)
  const { interest, verdict } = recipe
  const interests = Object.values(Interest)
    .filter((i) => verdict || i !== interest)
    .map((i) => ({
      label:
        i === 'not_for_me'
          ? `${interestLabels[i]} (hides it)`
          : interestLabels[i],
      run: () => {
        // Saying I haven't cooked it takes back a verdict, once this is saved: it
        // hides this, and only the last change says if it failed.
        const saved = rate.mutateAsync({ interest: i })
        const thenClear = () => rate.mutate({ verdict: null })
        saved.then(verdict ? thenClear : undefined, () => {})
      },
    }))
  const verdicts = Object.values(Verdict)
    .filter((v) => v !== verdict)
    .map((v) => ({
      label: verdictLabels[v],
      run: () => rate.mutate({ verdict: v }),
    }))
  const clear = {
    label: 'Clear rating',
    run: () => {
      if (!verdict) return rate.mutate({ interest: null })
      const thenClear = () => rate.mutate({ interest: null })
      rate
        .mutateAsync({ verdict: null })
        .then(interest ? thenClear : undefined, () => {})
    },
  }
  const rated = !!(verdict || interest)
  return (
    <div>
      <ActionMenu
        label={`Rate ${recipe.name}`}
        text={
          verdict
            ? `Cooked: ${verdictLabels[verdict]}`
            : interest
              ? interestLabels[interest]
              : 'Rate it'
        }
        chosen={rated}
        disabled={disabled}
        groups={[
          { heading: 'Haven’t cooked it', actions: interests },
          { heading: 'Cooked it', actions: verdicts },
          ...(rated ? [{ actions: [clear] }] : []),
        ]}
      />
      {rate.isError && (
        <p className={styles.error} role="alert">
          That couldn’t be saved.
        </p>
      )}
    </div>
  )
}
