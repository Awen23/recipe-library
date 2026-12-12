import { getRouteApi } from '@tanstack/react-router'
import { useCallback } from 'react'

import { Filters } from './Filters'
import styles from './Library.module.css'
import { RecipeCard } from './RecipeCard'
import { isFiltered, type LibrarySearch } from './search'
import { SearchBox } from './SearchBox'
import { SortControl } from './SortControl'
import { useRecipes } from './useRecipes'

const route = getRouteApi('/')

/** The whole library: search, filters and sort over the matching recipes. */
export function Library() {
  const query = route.useSearch()
  const navigate = route.useNavigate()
  const recipes = useRecipes(query)
  const search = query.search ?? ''

  const change = useCallback(
    (changes: Partial<LibrarySearch>) =>
      navigate({
        search: (previous) => ({ ...previous, ...changes }),
        replace: true,
      }),
    [navigate],
  )
  const setSearch = useCallback(
    (text: string) => change({ search: text || undefined }),
    [change],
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
        <Filters search={query} onChange={change} />
        <div className={styles.toolbar}>
          <p className={styles.status} aria-live="polite">
            {recipes.isPending
              ? 'Loading recipes…'
              : recipes.isError
                ? ''
                : searching
                  ? 'Searching…'
                  : countText(recipes.data.length, search, isFiltered(query))}
          </p>
          <SortControl
            sort={query.sort ?? 'name'}
            descending={query.descending ?? false}
            onChange={change}
          />
        </div>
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

function countText(count: number, search: string, filtered: boolean): string {
  const narrowed = filtered ? ' with these filters' : ''
  if (count === 0) {
    return search
      ? `No recipes match “${search}”${narrowed}.`
      : `No recipes${narrowed}.`
  }
  const recipes = count === 1 ? '1 recipe' : `${count} recipes`
  if (!search) return `${recipes}${narrowed}`
  return `${recipes} ${count === 1 ? 'matches' : 'match'} “${search}”${narrowed}`
}
