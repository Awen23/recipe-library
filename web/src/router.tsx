import {
  createRootRoute,
  createRoute,
  createRouter,
  type RouterHistory,
  stripSearchParams,
} from '@tanstack/react-router'

import { Library } from './library/Library'
import { DEFAULTS, parseLibrarySearch } from './library/search'
import { parseQuery, stringifyQuery } from './query'

const rootRoute = createRootRoute()

const libraryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: parseLibrarySearch,
  search: { middlewares: [stripSearchParams(DEFAULTS)] },
  component: Library,
})

const routeTree = rootRoute.addChildren([libraryRoute])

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
