import { Link, type RouteIds, useRouterState } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import styles from './Header.module.css'
import type { AppRouter } from './router'

/** A page in the header's nav. `routeId` is the route whose pages it's current
 * on, and `badge` shows beside its label, such as a count. */
interface NavItem {
  label: string
  to: '/' | '/stats'
  routeId: RouteIds<AppRouter['routeTree']>
  badge?: ReactNode
}

interface Props {
  /** More for the band, such as the library's search box. */
  children?: ReactNode
}

/** The band at the top of every page, with the nav between them. */
export function Header({ children }: Props) {
  const routeIds = useRouterState({
    select: (state) => state.matches.map((match) => match.routeId),
  })
  // The library link opens the whole library, without the last search.
  const items: NavItem[] = [
    { label: 'Library', to: '/', routeId: '/_library' },
    { label: 'Stats', to: '/stats', routeId: '/stats' },
  ]

  return (
    <header className={styles.header}>
      <div className={styles.content}>
        <img className={styles.logo} src="/favicon.svg" alt="" />
        <div>
          <p className={styles.title}>Recipe Library</p>
          <p className={styles.tagline}>From my cooking playlist</p>
        </div>
        <nav aria-label="Pages" className={styles.nav}>
          {items.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              className={styles.link}
              // Link marks only its own path current; the library is current
              // with a recipe open over it too.
              aria-current={
                routeIds.includes(item.routeId) ? 'page' : undefined
              }
            >
              {item.label}
              {item.badge}
            </Link>
          ))}
        </nav>
        {children}
      </div>
    </header>
  )
}
