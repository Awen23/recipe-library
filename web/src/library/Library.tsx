import { getRouteApi } from '@tanstack/react-router'
import { useCallback } from 'react'

import styles from './Library.module.css'
import { RecipeCard } from './RecipeCard'
import { SearchBox } from './SearchBox'
import { useRecipes } from './useRecipes'

const route = getRouteApi('/')

/** The whole library: a search box over the matching recipes. */
export function Library() {
  const { q = '' } = route.useSearch()
  const navigate = route.useNavigate()
  const recipes = useRecipes({ search: q || undefined })

  const search = useCallback(
    (text: string) =>
      navigate({ search: { q: text || undefined }, replace: true }),
    [navigate],
  )

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Recipe Library</h1>
        <SearchBox value={q} onSearch={search} />
      </header>
      <main>
        {recipes.isPending ? (
          <p className={styles.status}>Loading recipes…</p>
        ) : recipes.isError ? (
          <p className={styles.status} role="alert">
            The recipes couldn't be loaded. Is the API running?
          </p>
        ) : (
          <>
            <p className={styles.status} aria-live="polite">
              {countText(recipes.data.length, q)}
            </p>
            <ul className={styles.grid}>
              {recipes.data.map((recipe) => (
                <li key={recipe.id}>
                  <RecipeCard recipe={recipe} />
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  )
}

function countText(count: number, q: string): string {
  const recipes = count === 1 ? '1 recipe' : `${count} recipes`
  if (!q) return recipes
  return count === 0 ? `No recipes match “${q}”.` : `${recipes} match “${q}”`
}
