import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { listRecipes, type ListRecipesParams } from '../api/generated'

/** The recipes matching `params`. The last list stays on screen while the next loads. */
export function useRecipes(params: ListRecipesParams) {
  return useQuery({
    queryKey: ['recipes', params],
    queryFn: ({ signal }) => listRecipes(params, { signal }),
    placeholderData: keepPreviousData,
  })
}
