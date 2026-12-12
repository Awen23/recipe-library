import { getRouteApi, Outlet } from '@tanstack/react-router'
import { useCallback } from 'react'

import { Filters } from './Filters'
import styles from './Library.module.css'
import { RecipeCard } from './RecipeCard'
import { isFiltered, type LibrarySearch, NO_FILTERS } from './search'
import { SearchBox } from './SearchBox'
import { SortControl } from './SortControl'
import { useRecipes } from './useRecipes'

const route = getRouteApi('/_library')

/** The whole library: search, filters and sort over the matching recipes. */
export function Library() {
  const params = route.useSearch()
  const navigate = route.useNavigate()
  const recipes = useRecipes(params)
  const filtered = isFiltered(params)

  // Each filter or sort change can be undone with the back button; the search
  // replaces itself as it's typed.
  const change = useCallback(
    (changes: Partial<LibrarySearch>, replace = false) =>
      navigate({
        search: (previous) => ({ ...previous, ...changes }),
        replace,
      }),
    [navigate],
  )
  const setSearch = useCallback(
    (search: string) => change({ search }, true),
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
          value={params.search}
          onSearch={setSearch}
        />
      </header>
      <main>
        <Filters search={params} onChange={change} />
        <div className={styles.toolbar}>
          <p className={styles.status} aria-live="polite">
            {recipes.isPending
              ? 'Loading recipes…'
              : recipes.isError
                ? ''
                : searching
                  ? 'Searching…'
                  : countText(recipes.data.length, params)}
          </p>
          <button
            type="button"
            className={styles.unrated}
            aria-pressed={params.rated === false}
            // An unrated recipe has no interest or verdict, so those filters go.
            onClick={() =>
              change(
                params.rated === false
                  ? { rated: undefined }
                  : {
                      rated: false,
                      interest: [],
                      verdict: [],
                      cooked: undefined,
                    },
              )
            }
          >
            Not rated yet
          </button>
          <SortControl
            sort={params.sort}
            descending={params.descending}
            onChange={change}
          />
        </div>
        {recipes.isError && (
          <p className={styles.status} role="alert">
            The recipes couldn’t be loaded. Is the API running?
          </p>
        )}
        {recipes.data?.length === 0 && filtered && (
          <div className={styles.empty}>
            {params.rated === false && <p>Every recipe here is rated.</p>}
            {(params.interest.length > 0 || params.verdict.length > 0) && (
              <p>Rating filters only find recipes you’ve rated.</p>
            )}
            <button type="button" onClick={() => change(NO_FILTERS)}>
              Clear filters
            </button>
          </div>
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
      <Outlet />
    </div>
  )
}

function countText(count: number, params: LibrarySearch): string {
  const { search } = params
  const narrowed = !isFiltered(params)
    ? ''
    : isFiltered({ ...params, rated: undefined })
      ? ' with these filters'
      : params.rated
        ? ' rated'
        : ' not rated yet'
  if (count === 0) {
    return search
      ? `No recipes match “${search}”${narrowed}.`
      : `No recipes${narrowed}.`
  }
  const recipes = count === 1 ? '1 recipe' : `${count} recipes`
  if (!search) return `${recipes}${narrowed}`
  return `${recipes} ${count === 1 ? 'matches' : 'match'} “${search}”${narrowed}`
}
