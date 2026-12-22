import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  type RouterHistory,
  type SearchSchemaInput,
  stripSearchParams,
} from '@tanstack/react-router'

import { Library } from './library/Library'
import {
  DEFAULTS,
  type LibraryParams,
  parseLibraryParams,
} from './library/params'
import { parsePlanParams, type PlanParams } from './plan/params'
import { Plan } from './plan/Plan'
import { parseQuery, stringifyQuery } from './urlQuery'
import {
  LibraryRecipe,
  PlanRecipe,
  ShoppingRecipe,
  StatsRecipe,
} from './recipes/RecipeDetails'
import { Shopping } from './shopping/Shopping'
import {
  parseStatsParams,
  STATS_DEFAULTS,
  type StatsParams,
} from './stats/params'

const rootRoute = createRootRoute()

/** The library, whose search and filters every page keeps in the URL. */
const libraryRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: '_library',
  // Links may leave out any of it: what's missing means the default.
  validateSearch: (raw: Partial<LibraryParams> & SearchSchemaInput) =>
    parseLibraryParams(raw),
  search: { middlewares: [stripSearchParams(DEFAULTS)] },
  component: Library,
})

// The library alone: nothing is open over it.
const listRoute = createRoute({
  getParentRoute: () => libraryRoute,
  path: '/',
})

const recipeParams = {
  parse: ({ id }: { id: string }) => ({ id: Number(id) }),
  stringify: ({ id }: { id: number }) => ({ id: String(id) }),
}

/** A recipe, opened over the library. */
const recipeRoute = createRoute({
  getParentRoute: () => libraryRoute,
  path: 'recipes/$id',
  params: recipeParams,
  component: LibraryRecipe,
})

/** What the library adds up to. Loaded when first opened, with its charts. */
const statsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'stats',
  validateSearch: (raw: Partial<StatsParams> & SearchSchemaInput) =>
    parseStatsParams(raw),
  search: { middlewares: [stripSearchParams(STATS_DEFAULTS)] },
  component: lazyRouteComponent(() => import('./stats/Stats'), 'Stats'),
})

/** A recipe, opened over the stats. */
const statsRecipeRoute = createRoute({
  getParentRoute: () => statsRoute,
  path: 'recipes/$id',
  params: recipeParams,
  component: StatsRecipe,
})

/** What I'm going to cook. */
const planRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'plan',
  validateSearch: (raw: PlanParams & SearchSchemaInput) => parsePlanParams(raw),
  component: Plan,
})

/** A recipe, opened over the plan. */
const planRecipeRoute = createRoute({
  getParentRoute: () => planRoute,
  path: 'recipes/$id',
  params: recipeParams,
  component: PlanRecipe,
})

/** What to buy for the plan. */
const shoppingRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'shopping',
  component: Shopping,
})

/** A recipe, opened over the shopping list. */
const shoppingRecipeRoute = createRoute({
  getParentRoute: () => shoppingRoute,
  path: 'recipes/$id',
  params: recipeParams,
  component: ShoppingRecipe,
})

const routeTree = rootRoute.addChildren([
  libraryRoute.addChildren([listRoute, recipeRoute]),
  planRoute.addChildren([planRecipeRoute]),
  statsRoute.addChildren([statsRecipeRoute]),
  shoppingRoute.addChildren([shoppingRecipeRoute]),
])

/** The app's routes. Tests pass a memory history instead of the browser's. */
export function createAppRouter(history?: RouterHistory) {
  return createRouter({
    routeTree,
    history,
    parseSearch: parseQuery,
    stringifySearch: stringifyQuery,
  })
}

export type AppRouter = ReturnType<typeof createAppRouter>

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter
  }
}
