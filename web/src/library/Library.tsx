import type { UseQueryResult } from '@tanstack/react-query'
import { getRouteApi, Outlet } from '@tanstack/react-router'
import { useCallback, useState } from 'react'

import type { RecipeSummaryResponse } from '../api/generated'
import { Header } from '../Header'
import { useChangePlan, usePlan } from '../plan/usePlan'
import { Filters } from './Filters'
import styles from './Library.module.css'
import { isFiltered, type LibraryParams, NO_FILTERS, UNRATED } from './params'
import { RecipeCard } from './RecipeCard'
import { SearchBox } from './SearchBox'
import { SortControl } from './SortControl'
import { useRecipes } from './useRecipes'

const route = getRouteApi('/_library')

/** The whole library: search, filters and sort over the matching recipes. */
export function Library() {
  const params = route.useSearch()
  const navigate = route.useNavigate()
  const recipes = useRecipes(params)
  const unrated = params.rated === false
  const starred = params.starred === true
  const planned = usePlan(plannedIds).data
  const changePlan = useChangePlan()
  const [addFailed, setAddFailed] = useState(false)
  // The starred ones shown, once the plan is known, that aren't on it yet.
  const starredToAdd =
    starred && planned
      ? (recipes.data ?? []).filter((r) => r.starred && !planned.has(r.id))
      : []

  // Each filter or sort change can be undone with the back button; the search
  // replaces itself as it's typed.
  const change = useCallback(
    (changes: Partial<LibraryParams>, replace = false) =>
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

  return (
    <>
      <Header>
        <SearchBox
          className={styles.search}
          value={params.search}
          onSearch={setSearch}
        />
      </Header>
      <main className={styles.page}>
        <h1 className="visually-hidden">Library</h1>
        <Filters params={params} onChange={change} />
        <div className={styles.toolbar}>
          <p className={styles.status} aria-live="polite">
            {statusText(recipes, params)}
          </p>
          <div className={styles.quick}>
            <button
              type="button"
              aria-pressed={unrated}
              onClick={() => change(unrated ? { rated: undefined } : UNRATED)}
            >
              Not rated yet
            </button>
            <button
              type="button"
              aria-pressed={starred}
              onClick={() => change({ starred: starred ? undefined : true })}
            >
              <span aria-hidden>★ </span>Starred
            </button>
            {starredToAdd.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setAddFailed(false)
                  // Each is saved in turn; any of them may fail.
                  void Promise.allSettled(
                    starredToAdd.map((add) => changePlan.mutateAsync({ add })),
                  ).then((results) =>
                    setAddFailed(results.some((r) => r.status === 'rejected')),
                  )
                }}
              >
                Add {starredToAdd.length} to plan
              </button>
            )}
          </div>
          <SortControl
            sort={params.sort}
            descending={params.descending}
            onChange={change}
          />
        </div>
        {starred && addFailed && (
          <p role="alert">
            Some starred recipes couldn’t be added to the plan.
          </p>
        )}
        {recipes.isError && (
          <p role="alert">
            The recipes couldn’t be loaded. Is the API running?
          </p>
        )}
        {recipes.data?.length === 0 && isFiltered(params) && (
          <div className={styles.empty}>
            {(params.interest.length > 0 || params.verdict.length > 0) && (
              <p>Rating filters only find recipes you’ve rated.</p>
            )}
            <button type="button" onClick={() => change(NO_FILTERS)}>
              Clear filters
            </button>
          </div>
        )}
        {recipes.data && (
          <ul className={styles.grid} aria-busy={recipes.isPlaceholderData}>
            {recipes.data.map((recipe) => (
              <li key={recipe.id}>
                <RecipeCard recipe={recipe} />
              </li>
            ))}
          </ul>
        )}
      </main>
      <Outlet />
    </>
  )
}

function plannedIds(plan: { id: number }[]): ReadonlySet<number> {
  return new Set(plan.map((r) => r.id))
}

function statusText(
  recipes: UseQueryResult<RecipeSummaryResponse[]>,
  params: LibraryParams,
): string {
  if (recipes.isPending) return 'Loading recipes…'
  if (recipes.isError) return ''
  // While a new search loads, the last results stay on screen, dimmed.
  if (recipes.isPlaceholderData) return 'Searching…'
  if (params.rated !== false) return countText(recipes.data.length, params)
  // Cards rated since the list loaded stay on screen, but are counted as done.
  const left = recipes.data.filter((r) => !r.interest && !r.verdict).length
  return countText(left, params)
}

function countText(count: number, params: LibraryParams): string {
  const { search } = params
  const noun = params.rated === false ? 'unrated recipe' : 'recipe'
  const filters = isFiltered(params) ? ' with these filters' : ''
  if (count === 0) {
    if (params.rated === false && !search && !filters) {
      return 'Every recipe is rated.'
    }
    return search
      ? `No ${noun}s match “${search}”${filters}.`
      : `No ${noun}s${filters}.`
  }
  const recipes = count === 1 ? `1 ${noun}` : `${count} ${noun}s`
  if (!search) return `${recipes}${filters}`
  return `${recipes} ${count === 1 ? 'matches' : 'match'} “${search}”${filters}`
}
