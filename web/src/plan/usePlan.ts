import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSyncExternalStore } from 'react'

import {
  addToPlan,
  clearCooked,
  getPlan,
  type PlannedRecipeResponse,
  type RecipeSummaryResponse,
  removeFromPlan,
  restoreToPlan,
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

// When a change to the plan last failed, or 0 once one made after it is saved.
// One tapped before the failure, still waiting its turn, doesn't clear it:
// mutations' own `submittedAt` is when they were tapped, not when they ran.
let failedAt = 0
const failureListeners = new Set<() => void>()
function setFailedAt(at: number) {
  failedAt = at
  failureListeners.forEach((listener) => listener())
}

/** Whether a change to the plan couldn't be saved since `since` (from
 * `Date.now()`), from any button, even one no longer shown, and no change made
 * after it has been saved. */
export function usePlanFailedSince(since: number): boolean {
  const at = useSyncExternalStore(
    (listener) => {
      failureListeners.add(listener)
      return () => failureListeners.delete(listener)
    },
    () => failedAt,
  )
  return at > 0 && at >= since
}

/** A change to the plan. */
export type PlanChange =
  | { add: RecipeSummaryResponse } // or, if it's cooked, plan it again
  | { remove: number }
  | { restore: PlannedRecipeResponse } // undo taking it off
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
          : 'restore' in change
            ? restoreToPlan(change.restore.id)
            : clearCooked(),
    onMutate: async (change) => {
      const madeAt = Date.now()
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData<Plan>(
        queryKey,
        (plan) => plan && changed(plan, change),
      )
      return { madeAt }
    },
    onSuccess: (plan, _change, context) => {
      if (failedAt && context && context.madeAt > failedAt) setFailedAt(0)
      if (isLatest()) queryClient.setQueryData(queryKey, plan)
      void queryClient.invalidateQueries({ queryKey: recipeKeys.shopping() })
    },
    onError: () => {
      setFailedAt(Date.now())
      if (isLatest()) void queryClient.invalidateQueries({ queryKey })
    },
  })
}

function changed(plan: Plan, change: PlanChange): Plan {
  const now = new Date().toISOString()
  if ('add' in change) {
    const { add } = change
    if (plan.some((r) => r.id === add.id && !r.cooked_at)) return plan
    return [
      ...plan.filter((r) => r.id !== add.id),
      { ...add, added_at: now, cooked_at: null, shopped_at: null },
    ]
  }
  if ('remove' in change) return plan.filter((r) => r.id !== change.remove)
  if ('restore' in change) {
    const { restore } = change
    return [...plan.filter((r) => r.id !== restore.id), restore].sort((a, b) =>
      a.added_at.localeCompare(b.added_at),
    )
  }
  return plan.filter((r) => !r.cooked_at)
}

/** How many recipes on the plan are left to cook. */
export function countToCook(plan: Plan): number {
  return plan.filter((r) => !r.cooked_at).length
}
