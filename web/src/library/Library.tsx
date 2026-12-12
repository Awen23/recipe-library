import { getRouteApi } from '@tanstack/react-router'
import { useCallback } from 'react'

import styles from './Library.module.css'
import { RecipeCard } from './RecipeCard'
import { SearchBox } from './SearchBox'
import { useRecipes } from './useRecipes'

const route = getRouteApi('/')

/** The whole library: a search box over the matching recipes. */
export function Library() {
  const { search = '' } = route.useSearch()
  const navigate = route.useNavigate()
  const recipes = useRecipes({ search: search || undefined })

  const setSearch = useCallback(
    (text: string) =>
      navigate({
        search: (previous) => ({ ...previous, search: text || undefined }),
        replace: true,
      }),
    [navigate],
  )

  // While a new search loads, the last results stay on screen, dimmed.
  const searching = recipes.isPlaceholderData

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>Recipe Library</h1>
        <SearchBox
          className={styles.search}
          value={search}
          onSearch={setSearch}
        />
      </header>
      <main>
        <p className={styles.status} aria-live="polite">
          {recipes.isPending
            ? 'Loading recipes…'
            : recipes.isError
              ? ''
              : searching
                ? 'Searching…'
                : countText(recipes.data.length, search)}
        </p>
        {recipes.isError && (
          <p className={styles.status} role="alert">
            The recipes couldn’t be loaded. Is the API running?
          </p>
        )}
        {recipes.data && (
          <ul className={styles.grid} aria-busy={searching}>
            {recipes.data.map((recipe) => (
              <li key={recipe.id}>
                <RecipeCard recipe={recipe} />
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  )
}

function countText(count: number, search: string): string {
  if (!search) return count === 1 ? '1 recipe' : `${count} recipes`
  if (count === 0) return `No recipes match “${search}”.`
  return count === 1
    ? `1 recipe matches “${search}”`
    : `${count} recipes match “${search}”`
}
