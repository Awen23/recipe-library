import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'

import { listRecipes, type ListRecipesParams } from '../api/generated'
import { SearchBox } from '../library/SearchBox'
import { recipeKeys } from '../recipes/recipeKeys'
import { thumbnailSrcSet } from '../recipes/youtube'
import styles from './AddRecipes.module.css'
import { PlanToggle } from './PlanToggle'
import { plannedIds, useAddAll } from './useAddAll'
import { usePlan } from './usePlan'

interface Props {
  search: string
  onSearch: (search: string) => void
}

/** Find recipes to put on the plan without leaving it: my starred ones, or
 * any by searching. */
export function AddRecipes({ search, onSearch }: Props) {
  const query: ListRecipesParams = search ? { search } : { starred: true }
  const found = useQuery({
    queryKey: recipeKeys.list(query),
    queryFn: ({ signal }) => listRecipes(query, { signal }),
    placeholderData: keepPreviousData,
  })
  const planned = usePlan(plannedIds).data
  // Its failures are said by the page, as any change to the plan's are.
  const { addAll } = useAddAll()
  const recipes = found.data ?? []
  const toAdd = planned
    ? recipes.filter((r) => r.starred && !planned.has(r.id))
    : []

  return (
    <div className={styles.add}>
      <div className={styles.top}>
        <SearchBox
          className={styles.search}
          label="Search recipes to add"
          value={search}
          onSearch={onSearch}
        />
        {!search && !found.isPlaceholderData && toAdd.length > 0 && (
          <button type="button" onClick={() => addAll(toAdd)}>
            Add all {toAdd.length} starred
          </button>
        )}
      </div>
      <p className={styles.status} aria-live="polite">
        {found.isPlaceholderData
          ? 'Searching…'
          : statusText(found.isPending, found.isError, search, recipes.length)}
      </p>
      {recipes.length > 0 && (
        <ul className={styles.list} aria-busy={found.isPlaceholderData}>
          {recipes.map((recipe) => (
            <li key={recipe.id} className={styles.row}>
              <img
                className={styles.thumbnail}
                src={recipe.thumbnail_url}
                srcSet={thumbnailSrcSet(recipe.video_id)}
                sizes="5rem"
                alt=""
                loading="lazy"
              />
              <div className={styles.text}>
                <Link
                  className={styles.name}
                  to="/recipes/$id"
                  params={{ id: recipe.id }}
                >
                  {recipe.name}
                </Link>
                <span className={styles.channel}>{recipe.channel}</span>
              </div>
              <PlanToggle recipe={recipe} compact showError={false} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function statusText(
  pending: boolean,
  error: boolean,
  search: string,
  count: number,
): string {
  if (pending) return 'Loading recipes…'
  if (error) return 'The recipes couldn’t be loaded. Is the API running?'
  if (search) {
    if (count === 0) return `No recipes match “${search}”.`
    return `${count === 1 ? '1 recipe matches' : `${count} recipes match`} “${search}”`
  }
  if (count === 0) {
    return 'No starred recipes. Search for any recipe to add it.'
  }
  return `Your starred recipes, or search for any other.`
}
