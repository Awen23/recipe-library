import type { RecipeSummaryResponse } from '../api/generated'
import { useRate } from './useRate'

/** Star a recipe, or take its star off, in words. */
export function StarButton({
  recipe,
}: {
  recipe: Pick<RecipeSummaryResponse, 'id' | 'name' | 'starred'>
}) {
  const rate = useRate(recipe.id)
  return (
    <>
      <button
        type="button"
        aria-label={`Star ${recipe.name}`}
        aria-pressed={recipe.starred}
        data-star
        onClick={() => rate.mutate({ starred: !recipe.starred })}
      >
        {recipe.starred ? '★ Starred' : '☆ Star'}
      </button>
      {rate.isError && <span role="alert">That couldn’t be saved.</span>}
    </>
  )
}
