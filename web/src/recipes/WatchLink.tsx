import type { RecipeSummaryResponse } from '../api/generated'
import { formatTime, watchUrl } from './youtube'

type Watched = Pick<
  RecipeSummaryResponse,
  'name' | 'video_id' | 'start_seconds' | 'recipes_in_video'
>

/** A link to the recipe's video, from where the recipe starts if that's known. */
export function WatchLink({
  recipe,
  className,
}: {
  recipe: Watched
  className?: string
}) {
  return (
    <a
      className={className}
      href={watchUrl(recipe.video_id, recipe.start_seconds)}
      target="_blank"
      rel="noreferrer"
    >
      {watchText(recipe.start_seconds, recipe.recipes_in_video > 1)}
      <span className="visually-hidden">
        {' '}
        {recipe.name} on YouTube (opens in a new tab)
      </span>
    </a>
  )
}

function watchText(start: number | null, shared: boolean): string {
  if (start !== null) return `Watch from ${formatTime(start)}`
  // In a video of several recipes, an unknown start means looking for it.
  return shared ? 'Watch (start not marked)' : 'Watch'
}
