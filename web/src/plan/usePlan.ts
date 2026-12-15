import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'

import {
  addToPlan,
  clearCooked,
  getPlan,
  type PlannedRecipeResponse,
  type RecipeSummaryResponse,
  removeFromPlan,
  setCooked,
} from '../api/generated'
import { recipeKeys } from '../recipes/recipeKeys'

export type Plan = PlannedRecipeResponse[]

/** The cooking plan, or what `select` picks from it: one query for every page
 * and card. Each change answers with the plan, so it isn't fetched again as
 * each card comes up, which could undo a change still saving. */
export function usePlan<T = Plan>(select?: (plan: Plan) => T) {
  return useQuery({
    queryKey: recipeKeys.plan(),
    queryFn: ({ signal }) => getPlan({ signal }),
    select,
    staleTime: 5 * 60 * 1000,
  })
}

/** Whether a change to the plan made since `since` (from `Date.now()`)
 * couldn't be saved, from any button, even one no longer shown, and none has
 * been saved after it. */
export function usePlanFailedSince(since: number): boolean {
  const changes = useMutationState({
    filters: {
      mutationKey: ['plan'],
      predicate: (mutation) => mutation.state.submittedAt >= since,
    },
    select: ({ state }) => ({ at: state.submittedAt, status: state.status }),
  })
  const lastSaved = Math.max(
    since,
    ...changes.filter((c) => c.status === 'success').map((c) => c.at),
  )
  return changes.some((c) => c.status === 'error' && c.at >= lastSaved)
}

/** A change to the plan. */
export type PlanChange =
  | { add: RecipeSummaryResponse }
  | { remove: number }
  | { cook: number; cooked: boolean }
  | { clearCooked: true }

/** Change the plan. It shows at once, and the API answers with the plan. */
export function useChangePlan() {
  const queryClient = useQueryClient()
  const queryKey = recipeKeys.plan()
  const mutationKey = ['plan']
  // A newer change shows what the user did last, so it mustn't be overwritten.
  const isLatest = () => queryClient.isMutating({ mutationKey }) === 1

  return useMutation({
    mutationKey,
    // Saved in the order they were made.
    scope: { id: 'plan' },
    mutationFn: (change: PlanChange) =>
      'add' in change
        ? addToPlan(change.add.id)
        : 'remove' in change
          ? removeFromPlan(change.remove)
          : 'cook' in change
            ? setCooked(change.cook, { cooked: change.cooked })
            : clearCooked(),
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData<Plan>(
        queryKey,
        (plan) => plan && changed(plan, change),
      )
    },
    onSuccess: (plan) => {
      if (isLatest()) queryClient.setQueryData(queryKey, plan)
    },
    onError: () => {
      if (isLatest()) void queryClient.invalidateQueries({ queryKey })
    },
  })
}

function changed(plan: Plan, change: PlanChange): Plan {
  const now = new Date().toISOString()
  if ('add' in change) {
    const { add } = change
    if (plan.some((r) => r.id === add.id)) return plan
    return [...plan, { ...add, added_at: now, cooked_at: null }]
  }
  if ('remove' in change) return plan.filter((r) => r.id !== change.remove)
  if ('cook' in change) {
    return plan.map((r) =>
      r.id !== change.cook
        ? r
        : { ...r, cooked_at: change.cooked ? (r.cooked_at ?? now) : null },
    )
  }
  return plan.filter((r) => !r.cooked_at)
}

/** How many recipes on the plan are left to cook. */
export function countToCook(plan: Plan): number {
  return plan.filter((r) => !r.cooked_at).length
}
