import {
  createRootRoute,
  createRoute,
  createRouter,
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
import { parseQuery, stringifyQuery } from './urlQuery'
import { RecipeDetails } from './recipes/RecipeDetails'
import { Stats } from './stats/Stats'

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

/** A recipe, opened over the library. */
const recipeRoute = createRoute({
  getParentRoute: () => libraryRoute,
  path: 'recipes/$id',
  params: {
    parse: ({ id }) => ({ id: Number(id) }),
    stringify: ({ id }) => ({ id: String(id) }),
  },
  component: RecipeDetails,
})

/** What the library adds up to. */
const statsRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: 'stats',
  component: Stats,
})

const routeTree = rootRoute.addChildren([
  libraryRoute.addChildren([listRoute, recipeRoute]),
  statsRoute,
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
