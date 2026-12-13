import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { listRecipes } from '../api/generated'
import { recipeKeys } from '../recipes/recipeKeys'
import { type LibraryParams, toApiParams } from './params'

/** The recipes `params` find. The last list stays on screen while the next
 * loads, and isn't fetched again on coming back to the tab (from a video, say),
 * so cards rated meanwhile stay where they are. */
export function useRecipes(params: LibraryParams) {
  const query = toApiParams(params)
  return useQuery({
    queryKey: recipeKeys.list(query),
    queryFn: ({ signal }) => listRecipes(query, { signal }),
    placeholderData: keepPreviousData,
    refetchOnWindowFocus: false,
  })
}
