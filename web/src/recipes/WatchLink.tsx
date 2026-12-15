import type { RecipeSummaryResponse } from '../api/generated'
import { ExternalLink } from './ExternalLink'
import { formatTime, watchUrl } from './youtube'

interface Props {
  recipe: Pick<
    RecipeSummaryResponse,
    'name' | 'video_id' | 'start_seconds' | 'recipes_in_video'
  >
  className?: string
  /** Just "YouTube ↗", for a corner of the thumbnail, with where the recipe
   * starts if `timed`; the rest is said. */
  short?: 'plain' | 'timed'
}

/** A link to the recipe's video, from where the recipe starts if that's known. */
export function WatchLink({ recipe, className, short }: Props) {
  const text = watchText(recipe.start_seconds, recipe.recipes_in_video > 1)
  if (short) {
    return (
      <ExternalLink
        className={className}
        href={watchUrl(recipe.video_id, recipe.start_seconds)}
        hiddenText={`: ${text}, ${recipe.name}`}
      >
        YouTube
        {short === 'timed' && recipe.start_seconds !== null && (
          <span aria-hidden> {formatTime(recipe.start_seconds)}</span>
        )}
        <span aria-hidden> ↗</span>
      </ExternalLink>
    )
  }
  return (
    <ExternalLink
      className={className}
      href={watchUrl(recipe.video_id, recipe.start_seconds)}
      hiddenText={`${recipe.name} on YouTube`}
    >
      {text}
    </ExternalLink>
  )
}

function watchText(start: number | null, shared: boolean): string {
  if (start !== null) return `Watch from ${formatTime(start)}`
  // In a video of several recipes, an unknown start means looking for it.
  return shared ? 'Watch (start not marked)' : 'Watch'
}
