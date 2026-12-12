import { useQuery } from '@tanstack/react-query'

import { getRecipe } from '../api/generated'
import { recipeKeys } from './recipeKeys'

/** Recipe `id`, with its ingredients and method. */
export function useRecipe(id: number) {
  return useQuery({
    queryKey: recipeKeys.detail(id),
    queryFn: ({ signal }) => getRecipe(id, { signal }),
  })
}
