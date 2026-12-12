import { useMutation, useQueryClient } from '@tanstack/react-query'

import {
  type Interest,
  type RecipeDetailsResponse,
  type RecipeSummaryResponse,
  setInterest,
  setVerdict,
  type Verdict,
} from '../api/generated'
import { recipeKeys } from './queries'

/** One rating to set, or to clear with null. */
export type RatingChange =
  { interest: Interest | null } | { verdict: Verdict | null }

/** Rate recipe `id`. It shows at once; lists keep the card where it is, even
 * if it no longer belongs, so nothing jumps, and are fetched again when next
 * shown. */
export function useRate(id: number) {
  const queryClient = useQueryClient()
  const show = (change: RatingChange) => {
    queryClient.setQueriesData<RecipeSummaryResponse[]>(
      { queryKey: recipeKeys.lists() },
      (list) =>
        list?.map((recipe) =>
          recipe.id === id ? { ...recipe, ...change } : recipe,
        ),
    )
    queryClient.setQueryData<RecipeDetailsResponse>(
      recipeKeys.detail(id),
      (recipe) => recipe && { ...recipe, ...change },
    )
  }

  return useMutation({
    // One recipe's ratings are saved in the order they were made.
    scope: { id: `rate-${id}` },
    mutationFn: (change: RatingChange) =>
      'interest' in change ? setInterest(id, change) : setVerdict(id, change),
    onMutate: show,
    // Again, for lists that arrived while it was saving.
    onSuccess: (_saved, change) => show(change),
    // What's saved is unknown, so the lists on screen are fetched again.
    onError: () =>
      queryClient.invalidateQueries({ queryKey: recipeKeys.lists() }),
    onSettled: () =>
      queryClient.invalidateQueries({
        queryKey: recipeKeys.all,
        refetchType: 'none',
      }),
  })
}
