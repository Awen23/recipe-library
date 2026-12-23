import { Link, linkOptions } from '@tanstack/react-router'
import { useState } from 'react'

import type { RecipeSummaryResponse } from '../api/generated'
import { PlanToggle } from '../plan/PlanToggle'
import { RatingControls } from '../recipes/RatingControls'
import { NotesBox } from '../recipes/RecipeNotes'
import { CardVideo } from './CardVideo'
import styles from './RecipeCard.module.css'

export function RecipeCard({ recipe }: { recipe: RecipeSummaryResponse }) {
  // Notes come up once I say I've cooked it, and stay while the card is shown.
  const [cooked, setCooked] = useState(false)
  // Opened over the page, keeping its search and the place scrolled to.
  const details = linkOptions({
    to: '/recipes/$id',
    params: { id: recipe.id },
    search: true,
    resetScroll: false,
  })
  return (
    <article
      className={styles.card}
      data-interest={recipe.interest ?? undefined}
    >
      <CardVideo recipe={recipe} details={details} />
      <div className={styles.body}>
        <h2 className={styles.name}>
          <Link {...details}>{recipe.name}</Link>
        </h2>
        <p className={styles.meta} title={recipe.video_title}>
          {recipe.channel} · {recipe.video_title}
        </p>
        {recipe.recipes_in_video > 1 && (
          <p className={styles.meta}>
            One of {recipe.recipes_in_video} recipes in this video
          </p>
        )}
        {!recipe.has_ingredients && (
          <p className={styles.meta}>No ingredient list found</p>
        )}
        <RatingControls
          className={styles.controls}
          recipe={recipe}
          onCooked={() => setCooked(true)}
        >
          <PlanToggle recipe={recipe} look="icon" />
        </RatingControls>
        {cooked && <NotesBox recipe={recipe} />}
      </div>
    </article>
  )
}
