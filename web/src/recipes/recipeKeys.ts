import type { GetStatsParams, ListRecipesParams } from '../api/generated'

/** The cache keys for recipes, so every list (or one recipe) can be reached at once. */
export const recipeKeys = {
  all: ['recipes'] as const,
  lists: () => [...recipeKeys.all, 'list'] as const,
  list: (params: ListRecipesParams) => [...recipeKeys.lists(), params] as const,
  detail: (id: number) => [...recipeKeys.all, 'detail', id] as const,
  // Under `all` too: rating a recipe on the plan can mark it cooked.
  plan: () => [...recipeKeys.all, 'plan'] as const,
  // Under `all`, so rating a recipe marks the stats out of date too.
  stats: (params: GetStatsParams) =>
    [...recipeKeys.all, 'stats', params] as const,
}
