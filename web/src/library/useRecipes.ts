import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { listRecipes, type ListRecipesParams } from '../api/generated'
import type { LibrarySearch } from './search'

/** The recipes `search` finds. The last list stays on screen while the next loads. */
export function useRecipes(search: LibrarySearch) {
  const params = apiParams(search)
  return useQuery({
    queryKey: ['recipes', params],
    queryFn: ({ signal }) => listRecipes(params, { signal }),
    placeholderData: keepPreviousData,
  })
}

// Named one by one: the router keeps keys it doesn't know, and the API refuses
// them.
function apiParams(search: LibrarySearch): ListRecipesParams {
  return {
    search: search.search,
    interest: search.interest,
    verdict: search.verdict,
    cooked: search.cooked,
    has_ingredients: search.has_ingredients,
    include_not_for_me: search.include_not_for_me,
    sort: search.sort,
    descending: search.descending,
  }
}
