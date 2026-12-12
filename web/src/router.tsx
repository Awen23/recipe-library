import {
  createRootRoute,
  createRoute,
  createRouter,
  type RouterHistory,
} from '@tanstack/react-router'

import { Library } from './library/Library'
import { parseLibrarySearch } from './library/search'

const rootRoute = createRootRoute()

const libraryRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: parseLibrarySearch,
  component: Library,
})

const routeTree = rootRoute.addChildren([libraryRoute])

/** The app's routes. Tests pass a memory history instead of the browser's. */
export function createAppRouter(history?: RouterHistory) {
  return createRouter({ routeTree, history })
}

export type AppRouter = ReturnType<typeof createAppRouter>

declare module '@tanstack/react-router' {
  interface Register {
    router: AppRouter
  }
}
