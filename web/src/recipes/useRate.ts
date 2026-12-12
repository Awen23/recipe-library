import { useMutation, useQueryClient } from '@tanstack/react-query'

import {
  type Interest,
  type RecipeSummaryResponse,
  setInterest,
  setVerdict,
  type Verdict,
} from '../api/generated'

/** One rating to set, or to clear with null. */
export type Rating = { interest: Interest | null } | { verdict: Verdict | null }

const LISTS = ['recipes', 'list']

/** Rate recipe `id`. Every list shows the new rating at once, goes back if the
 * API refuses it, and is then fetched again, in case the rating moves the recipe
 * in or out of it. */
export function useRate(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (rating: Rating) =>
      'interest' in rating ? setInterest(id, rating) : setVerdict(id, rating),
    onMutate: async (rating) => {
      await queryClient.cancelQueries({ queryKey: LISTS })
      const before = queryClient.getQueriesData<RecipeSummaryResponse[]>({
        queryKey: LISTS,
      })
      queryClient.setQueriesData<RecipeSummaryResponse[]>(
        { queryKey: LISTS },
        (list) =>
          list?.map((recipe) =>
            recipe.id === id ? { ...recipe, ...rating } : recipe,
          ),
      )
      return { before }
    },
    onError: (_error, _rating, context) => {
      for (const [key, list] of context?.before ?? []) {
        queryClient.setQueryData(key, list)
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['recipes'] }),
  })
}
