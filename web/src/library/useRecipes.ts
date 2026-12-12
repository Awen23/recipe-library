import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { listRecipes } from '../api/generated'
import { recipeKeys } from '../recipes/queries'
import { type LibrarySearch, toApiParams } from './search'

/** The recipes `search` finds. The last list stays on screen while the next loads. */
export function useRecipes(search: LibrarySearch) {
  const params = toApiParams(search)
  return useQuery({
    queryKey: recipeKeys.list(params),
    queryFn: ({ signal }) => listRecipes(params, { signal }),
    placeholderData: keepPreviousData,
  })
}
