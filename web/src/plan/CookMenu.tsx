import { type PlannedRecipeResponse, Verdict } from '../api/generated'
import { ActionMenu } from '../recipes/ActionMenu'
import { verdictLabels } from '../recipes/labels'
import { useRate, useUncook } from '../recipes/useRate'
import styles from './CookMenu.module.css'
import { useChangePlan } from './usePlan'

interface Props {
  recipe: PlannedRecipeResponse
  /** Called when it's said to be cooked. */
  onCooked?: () => void
  /** Whether it offers taking the recipe off, or a button beside it does. */
  canTakeOff?: boolean
}

/** Say a planned recipe is cooked, and what I thought of it; once it is, change
 * that, undo it, or plan it again. */
export function CookMenu({ recipe, onCooked, canTakeOff = true }: Props) {
  const rate = useRate(recipe.id)
  const uncook = useUncook(recipe.id)
  const change = useChangePlan()
  const { verdict, cooked_at: cooked } = recipe

  const give = (label: string, given: Verdict) => ({
    label,
    run: () => {
      rate.mutate({ verdict: given })
      if (!cooked) onCooked?.()
    },
  })
  const others = Object.values(Verdict)
    .filter((v) => v !== verdict)
    .map((v) => give(verdictLabels[v], v))
  const again =
    verdict && give(`Same as last time: ${verdictLabels[verdict]}`, verdict)

  const groups = cooked
    ? [
        { actions: others },
        {
          actions: [
            { label: 'Not cooked after all', run: () => uncook.mutate() },
            {
              label: 'Plan it again',
              run: () => change.mutate({ add: recipe }),
            },
          ],
        },
      ]
    : [
        { actions: again ? [again, ...others] : others },
        ...(canTakeOff
          ? [
              {
                actions: [
                  {
                    label: 'Not making it: take it off',
                    run: () => change.mutate({ remove: recipe.id }),
                  },
                ],
              },
            ]
          : []),
      ]

  return (
    <div className={styles.cook}>
      <ActionMenu
        label={`Cooked ${recipe.name}?`}
        text={
          !cooked
            ? 'Cooked it?'
            : verdict
              ? `Cooked: ${verdictLabels[verdict]}`
              : 'Cooked'
        }
        chosen={!!cooked}
        groups={groups}
      />
      {(rate.isError || uncook.isError) && (
        <p className={styles.error} role="alert">
          That couldn’t be saved.
        </p>
      )}
    </div>
  )
}
