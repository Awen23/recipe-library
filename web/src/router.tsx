import {
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  type RouterHistory,
} from '@tanstack/react-router'

import { Library } from './library/Library'
import { parseLibrarySearch } from './library/search'

const rootRoute = createRootRoute({ component: Outlet })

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

declare module '@tanstack/react-router' {
  interface Register {
    router: ReturnType<typeof createAppRouter>
  }
}
