import { Link, linkOptions } from '@tanstack/react-router'
import { useState } from 'react'

import type { PlannedRecipeResponse } from '../api/generated'
import card from '../library/RecipeCard.module.css'
import { CardVideo } from '../library/CardVideo'
import { verdictLabels } from '../recipes/labels'
import { NotesBox } from '../recipes/RecipeNotes'
import { CookMenu } from './CookMenu'
import styles from './PlanCard.module.css'

/** A planned recipe: play it, open it, or say it's cooked. */
export function PlanCard({ recipe }: { recipe: PlannedRecipeResponse }) {
  // Once cooked, notes come up to write, or when I choose to change them.
  const [writing, setWriting] = useState<'cooked' | 'editing'>()
  const details = linkOptions({
    to: '/plan/recipes/$id',
    params: { id: recipe.id },
    search: true,
    resetScroll: false,
  })
  const cooked = !!recipe.cooked_at
  return (
    <article className={card.card}>
      <CardVideo recipe={recipe} details={details} />
      <div className={card.body}>
        <h3 className={card.name}>
          <Link {...details}>{recipe.name}</Link>
        </h3>
        <p className={card.meta}>{recipe.channel}</p>
        {!cooked && <LastTime recipe={recipe} />}
        {!cooked && !recipe.has_ingredients && !recipe.shopped_at && (
          <p className={styles.line}>
            No ingredient list. <Link {...details}>Write one</Link>
          </p>
        )}
        {cooked && recipe.notes && !writing && (
          <p className={styles.line}>
            “{recipe.notes}”{' '}
            <button
              type="button"
              className={styles.edit}
              aria-label={`Edit notes on ${recipe.name}`}
              onClick={() => setWriting('editing')}
            >
              Edit
            </button>
          </p>
        )}
        <div className={styles.controls}>
          <CookMenu recipe={recipe} onCooked={() => setWriting('cooked')} />
        </div>
        {cooked && writing && (
          <NotesBox recipe={recipe} autoFocus={writing === 'editing'} />
        )}
      </div>
    </article>
  )
}

/** What I'd change since I last cooked it, or what I thought of it. The menu has
 * the verdict too, so notes come without it. */
function LastTime({ recipe }: { recipe: PlannedRecipeResponse }) {
  const { verdict, notes } = recipe
  if (!verdict && !notes) return null
  return (
    <p className={`${styles.line} ${styles.last}`} title={notes ?? undefined}>
      Last time{' '}
      {notes
        ? `you noted: “${notes}”`
        : verdict && `you said: ${verdictLabels[verdict].toLowerCase()}`}
    </p>
  )
}
