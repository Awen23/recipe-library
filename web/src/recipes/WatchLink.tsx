import type { RecipeSummaryResponse } from '../api/generated'
import { ExternalLink } from './ExternalLink'
import { formatTime, watchUrl } from './youtube'

interface Props {
  recipe: Pick<
    RecipeSummaryResponse,
    'video_id' | 'start_seconds' | 'recipes_in_video'
  >
  className?: string
}

/** A link to the recipe's video, from where the recipe starts if that's known. */
export function WatchLink({ recipe, className }: Props) {
  return (
    <ExternalLink
      className={className}
      href={watchUrl(recipe.video_id, recipe.start_seconds)}
    >
      {watchText(recipe.start_seconds, recipe.recipes_in_video > 1)}
    </ExternalLink>
  )
}

function watchText(start: number | null, shared: boolean): string {
  if (start) return `Watch on YouTube from ${formatTime(start)}`
  // In a video of several recipes, an unknown start means looking for it.
  return shared && start === null
    ? 'Watch on YouTube (start not marked)'
    : 'Watch on YouTube'
}
