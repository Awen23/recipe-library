import type { QueryClient } from '@tanstack/react-query'

import type {
  PlannedRecipeResponse,
  RecipeDetailsResponse,
  RecipeSummaryResponse,
} from '../api/generated'
import { recipeKeys } from './recipeKeys'

/** Show a change to recipe `id` everywhere it's cached: in every list, its
 * details and the plan. */
export function showChange(
  queryClient: QueryClient,
  id: number,
  change: Partial<RecipeSummaryResponse>,
) {
  queryClient.setQueriesData<RecipeSummaryResponse[]>(
    { queryKey: recipeKeys.lists() },
    (list) => list?.map((r) => (r.id === id ? { ...r, ...change } : r)),
  )
  queryClient.setQueryData<RecipeDetailsResponse>(
    recipeKeys.detail(id),
    (recipe) => recipe && { ...recipe, ...change },
  )
  queryClient.setQueryData<PlannedRecipeResponse[]>(recipeKeys.plan(), (plan) =>
    plan?.map((r) => (r.id === id ? { ...r, ...change } : r)),
  )
}
