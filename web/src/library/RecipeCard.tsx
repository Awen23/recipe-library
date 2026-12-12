import { Link } from '@tanstack/react-router'

import type { RecipeSummaryResponse } from '../api/generated'
import { RatingControls } from '../recipes/RatingControls'
import { WatchLink } from '../recipes/WatchLink'
import { thumbnailSrcSet, watchUrl } from '../recipes/youtube'
import styles from './RecipeCard.module.css'

export function RecipeCard({ recipe }: { recipe: RecipeSummaryResponse }) {
  return (
    <article
      className={styles.card}
      data-interest={recipe.interest ?? undefined}
    >
      {/* A second way to the same video, so it's left out of tabbing. */}
      <a
        href={watchUrl(recipe.video_id, recipe.start_seconds)}
        target="_blank"
        rel="noreferrer"
        tabIndex={-1}
        aria-hidden
      >
        <img
          className={styles.thumbnail}
          src={recipe.thumbnail_url}
          srcSet={thumbnailSrcSet(recipe.video_id)}
          sizes="(width < 36rem) 8rem, 20rem"
          alt=""
          loading="lazy"
        />
      </a>
      <div className={styles.body}>
        <h2 className={styles.name}>
          <Link to="/recipes/$id" params={{ id: recipe.id }} search>
            {recipe.name}
          </Link>
        </h2>
        <p className={styles.video} title={recipe.video_title}>
          {recipe.channel} · {recipe.video_title}
        </p>
        {recipe.recipes_in_video > 1 && (
          <p className={styles.video}>
            One of {recipe.recipes_in_video} recipes in this video
          </p>
        )}
        {!recipe.has_ingredients && (
          <p className={styles.video}>No ingredient list found</p>
        )}
        <WatchLink className={styles.watch} recipe={recipe} />
        <RatingControls recipe={recipe} />
      </div>
    </article>
  )
}
