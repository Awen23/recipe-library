import { Link, type LinkOptions } from '@tanstack/react-router'

import type { RecipeSummaryResponse } from '../api/generated'
import { VideoPlayer } from '../recipes/VideoPlayer'
import { thumbnailSrcSet } from '../recipes/youtube'
import styles from './RecipeCard.module.css'

const THUMBNAIL_SIZES = '(width < 36rem) 8rem, 20rem'

interface Props {
  recipe: RecipeSummaryResponse
  /** The link to its details. */
  details: LinkOptions
}

/** A card's video, played in place, or a picture where it can't be. */
export function CardVideo({ recipe, details }: Props) {
  if (recipe.embeddable) {
    return (
      <VideoPlayer
        className={styles.thumbnail}
        recipe={recipe}
        sizes={THUMBNAIL_SIZES}
      />
    )
  }
  // A second way to the same recipe, so it's left out of tabbing. Its details
  // link to YouTube, as the player does once it plays.
  return (
    <Link {...details} className={styles.still} tabIndex={-1} aria-hidden>
      <img
        className={styles.thumbnail}
        src={recipe.thumbnail_url}
        srcSet={thumbnailSrcSet(recipe.video_id)}
        sizes={THUMBNAIL_SIZES}
        alt=""
        loading="lazy"
      />
    </Link>
  )
}
