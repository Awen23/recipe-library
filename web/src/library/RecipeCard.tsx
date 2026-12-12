import type { RecipeSummaryResponse } from '../api/generated'
import styles from './RecipeCard.module.css'
import { formatTime, watchUrl } from './youtube'

export function RecipeCard({ recipe }: { recipe: RecipeSummaryResponse }) {
  const start = recipe.start_seconds
  return (
    <article className={styles.card}>
      <img
        className={styles.thumbnail}
        src={recipe.thumbnail_url}
        alt=""
        loading="lazy"
      />
      <div className={styles.body}>
        <h2 className={styles.name}>{recipe.name}</h2>
        <p className={styles.video} title={recipe.video_title}>
          {recipe.channel} · {recipe.video_title}
        </p>
        <a
          className={styles.watch}
          href={watchUrl(recipe.video_id, start)}
          target="_blank"
          rel="noreferrer"
        >
          {start === null ? 'Watch' : `Watch from ${formatTime(start)}`}
          <span className={styles.hidden}> {recipe.name} on YouTube</span>
        </a>
      </div>
    </article>
  )
}
