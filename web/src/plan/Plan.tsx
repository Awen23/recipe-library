import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { Header } from '../Header'
import { RecipeCard } from '../library/RecipeCard'
import library from '../library/Library.module.css'
import { AddRecipes } from './AddRecipes'
import styles from './Plan.module.css'
import {
  type Plan as PlanData,
  useChangePlan,
  usePlan,
  usePlanFailedSince,
} from './usePlan'

/** What I'm going to cook, and what I've cooked since it was planned. */
export function Plan() {
  const plan = usePlan()
  const change = useChangePlan()
  // Taking a card off unmounts its button, so its error is shown here.
  const [openedAt] = useState(Date.now)
  const failed = usePlanFailedSince(openedAt)
  // Each card stays in the list it was first shown in until I come back, so
  // nothing jumps (or loses focus) as it's cooked: whether it was cooked then.
  const [placed, setPlaced] = useState<ReadonlyMap<number, boolean>>(new Map())
  const unplaced = plan.data?.filter((r) => !placed.has(r.id)) ?? []
  if (unplaced.length > 0) {
    setPlaced(
      new Map([
        ...placed,
        ...unplaced.map((r) => [r.id, !!r.cooked_at] as const),
      ]),
    )
  }
  // "Cooked again" brings up the notes box, as a verdict does.
  const [againIds, setAgainIds] = useState<ReadonlySet<number>>(new Set())

  // Open while nothing's planned, until I open or close it myself.
  const [addOpen, setAddOpen] = useState<boolean>()

  const data = plan.data ?? []
  const addingOpen = addOpen ?? data.length === 0
  const left = data.filter((r) => !r.cooked_at).length
  const anyCooked = data.length > left
  const firstToCook = data.filter((r) => placed.get(r.id) === false)
  const firstCooked = data.filter((r) => placed.get(r.id) === true)
  const cards = (recipes: PlanData) => (
    <ul className={library.grid}>
      {recipes.map((recipe) => (
        <li key={recipe.id}>
          <RecipeCard
            recipe={recipe}
            headingLevel={3}
            showNotes={againIds.has(recipe.id)}
          >
            {/* With no verdict yet, giving one marks it cooked. */}
            {(recipe.verdict || recipe.cooked_at) && (
              <button
                type="button"
                className={styles.again}
                aria-label={`Cooked again: ${recipe.name}`}
                aria-pressed={!!recipe.cooked_at}
                onClick={() => {
                  change.mutate({ cook: recipe.id, cooked: !recipe.cooked_at })
                  if (!recipe.cooked_at) {
                    setAgainIds((ids) => new Set(ids).add(recipe.id))
                  }
                }}
              >
                {recipe.cooked_at && <span aria-hidden>✓ </span>}
                Cooked again
              </button>
            )}
          </RecipeCard>
        </li>
      ))}
    </ul>
  )

  return (
    <>
      <Header />
      <main className={library.page}>
        <div className={styles.top}>
          <h1 className={styles.heading}>Plan</h1>
          {anyCooked && (
            <button
              type="button"
              onClick={() => change.mutate({ clearCooked: true })}
            >
              Clear cooked
            </button>
          )}
        </div>
        {plan.isPending && <p className={styles.status}>Loading the plan…</p>}
        {plan.isError && (
          <p role="alert">The plan couldn’t be loaded. Is the API running?</p>
        )}
        {failed && <p role="alert">A change to the plan couldn’t be saved.</p>}
        {plan.data?.length === 0 && (
          <p className={styles.status}>
            Nothing’s planned yet. Add your starred recipes below, search for
            any other, or add them from the <Link to="/">library</Link>.
          </p>
        )}
        {plan.data && (
          <details
            className={styles.adding}
            open={addingOpen}
            onToggle={(event) => setAddOpen(event.currentTarget.open)}
          >
            <summary className={styles.summary}>Add recipes</summary>
            {/* Only while open, so a closed one fetches nothing. */}
            {addingOpen && (
              <div className={styles.addBody}>
                <AddRecipes />
              </div>
            )}
          </details>
        )}
        {data.length > 0 && left === 0 && (
          <p className={styles.status}>Everything planned is cooked.</p>
        )}
        {firstToCook.length > 0 && (
          <section className={styles.section} aria-labelledby="to-cook">
            <h2 id="to-cook" className={styles.subheading}>
              To cook
            </h2>
            {cards(firstToCook)}
          </section>
        )}
        {firstCooked.length > 0 && (
          <section className={styles.section} aria-labelledby="cooked">
            <h2 id="cooked" className={styles.subheading}>
              Cooked
            </h2>
            {cards(firstCooked)}
          </section>
        )}
      </main>
    </>
  )
}
