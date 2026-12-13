import type { ListRecipesParams } from '../api/generated'

/** The cache keys for recipes, so every list (or one recipe) can be reached at once. */
export const recipeKeys = {
  all: ['recipes'] as const,
  lists: () => [...recipeKeys.all, 'list'] as const,
  list: (params: ListRecipesParams) => [...recipeKeys.lists(), params] as const,
  detail: (id: number) => [...recipeKeys.all, 'detail', id] as const,
}
