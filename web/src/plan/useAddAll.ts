import { useState } from 'react'

import type { RecipeSummaryResponse } from '../api/generated'
import { useChangePlan } from './usePlan'

/** Put several recipes on the plan, saved in turn, and say if any failed. */
export function useAddAll() {
  const change = useChangePlan()
  const [failed, setFailed] = useState(false)
  const addAll = (recipes: RecipeSummaryResponse[]) => {
    setFailed(false)
    void Promise.allSettled(
      recipes.map((add) => change.mutateAsync({ add })),
    ).then((results) => setFailed(results.some((r) => r.status === 'rejected')))
  }
  return { addAll, failed }
}

/** The IDs of the recipes on the plan, for `usePlan`'s `select`. */
export function plannedIds(plan: { id: number }[]): ReadonlySet<number> {
  return new Set(plan.map((r) => r.id))
}
