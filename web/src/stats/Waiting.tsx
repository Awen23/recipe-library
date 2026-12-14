import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import type { WaitingRecipeResponse } from '../api/generated'
import { savedAgo } from './format'
import styles from './Waiting.module.css'

/** The "want to cook" recipes I saved longest ago and haven't cooked. */
export function Waiting({ recipes }: { recipes: WaitingRecipeResponse[] }) {
  const [now] = useState(Date.now) // read once, so a render can't change it
  if (recipes.length === 0)
    return <p>Nothing marked “want to cook” is waiting to be cooked.</p>

  return (
    <ol className={styles.list}>
      {recipes.map((recipe) => (
        <li key={recipe.id} className={styles.recipe}>
          {/* A second way to the recipe, so it's left out of tabbing. */}
          <Link
            to="/recipes/$id"
            params={{ id: recipe.id }}
            tabIndex={-1}
            aria-hidden
          >
            <img
              className={styles.thumbnail}
              src={recipe.thumbnail_url}
              alt=""
              loading="lazy"
            />
          </Link>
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
            <SavedAgo addedAt={recipe.added_at} now={now} />
          </div>
        </li>
      ))}
    </ol>
  )
}

function SavedAgo({ addedAt, now }: { addedAt: string | null; now: number }) {
  const ago = addedAt && savedAgo(addedAt, now)
  return ago ? <span className={styles.meta}>Saved {ago}</span> : null
}
