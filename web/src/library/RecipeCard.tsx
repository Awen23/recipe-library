import type { RecipeSummaryResponse } from '../api/generated'
import { RatingControls } from '../recipes/RatingControls'
import styles from './RecipeCard.module.css'
import { formatTime, thumbnailSrcSet, watchUrl } from './youtube'

export function RecipeCard({ recipe }: { recipe: RecipeSummaryResponse }) {
  const url = watchUrl(recipe.video_id, recipe.start_seconds)
  const shared = recipe.recipes_in_video > 1
  return (
    <article
      className={styles.card}
      data-interest={recipe.interest ?? undefined}
    >
      {/* A second way to the same video, so it's left out of tabbing. */}
      <a href={url} target="_blank" rel="noreferrer" tabIndex={-1} aria-hidden>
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
        <h2 className={styles.name}>{recipe.name}</h2>
        <p className={styles.video} title={recipe.video_title}>
          {recipe.channel} · {recipe.video_title}
        </p>
        {shared && (
          <p className={styles.video}>
            One of {recipe.recipes_in_video} recipes in this video
          </p>
        )}
        <a className={styles.watch} href={url} target="_blank" rel="noreferrer">
          {watchText(recipe.start_seconds, shared)}
          <span className="visually-hidden">
            {' '}
            {recipe.name} on YouTube (opens in a new tab)
          </span>
        </a>
        <RatingControls recipe={recipe} />
      </div>
    </article>
  )
}

function watchText(start: number | null, shared: boolean): string {
  if (start !== null) return `Watch from ${formatTime(start)}`
  // In a video of several recipes, an unknown start means looking for it.
  return shared ? 'Watch (start not marked)' : 'Watch'
}
