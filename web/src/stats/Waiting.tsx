import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import type { WaitingRecipeResponse } from '../api/generated'
import { savedAgo } from './format'
import styles from './Waiting.module.css'

/** The "want to cook" recipes I saved longest ago and haven't cooked. */
export function Waiting({ recipes }: { recipes: WaitingRecipeResponse[] }) {
  const [now] = useState(Date.now) // read once, so a render can't change it
  if (recipes.length === 0)
    return <p>Nothing I want to cook is waiting: I’ve cooked it all.</p>

  return (
    <ol className={styles.list}>
      {recipes.map((recipe) => (
        <li key={recipe.id} className={styles.recipe}>
          <img
            className={styles.thumbnail}
            src={recipe.thumbnail_url}
            alt=""
            loading="lazy"
          />
          <div className={styles.body}>
            <Link
              to="/recipes/$id"
              params={{ id: recipe.id }}
              className={styles.name}
            >
              {recipe.name}
            </Link>
            <span className={styles.meta} title={recipe.video_title}>
              {recipe.video_title}
            </span>
            {recipe.added_at && (
              <span className={styles.meta}>
                Saved {savedAgo(recipe.added_at, now)}
              </span>
            )}
          </div>
        </li>
      ))}
    </ol>
  )
}
