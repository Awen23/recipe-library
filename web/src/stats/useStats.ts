import { keepPreviousData, useQuery } from '@tanstack/react-query'

import { getStats } from '../api/generated'
import { recipeKeys } from '../recipes/recipeKeys'
import { type StatsParams, toApiParams } from './params'

/** The library's counts. The last ones stay on screen while new ones load. */
export function useStats(params: StatsParams) {
  const query = toApiParams(params)
  return useQuery({
    queryKey: recipeKeys.stats(query),
    queryFn: ({ signal }) => getStats(query, { signal }),
    placeholderData: keepPreviousData,
  })
}
