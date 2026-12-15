import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import { Header } from '../Header'
import { RecipeCard } from '../library/RecipeCard'
import library from '../library/Library.module.css'
import styles from './Plan.module.css'
import { type Plan as PlanData, useChangePlan, usePlan } from './usePlan'

/** What I'm going to cook, and what I've cooked since it was planned. */
export function Plan() {
  const plan = usePlan()
  const change = useChangePlan()
  // Cooked on this visit, so their notes box stays as they move to "Cooked".
  const [justCooked, setJustCooked] = useState<ReadonlySet<number>>(new Set())
  const cooked = (id: number) => setJustCooked((ids) => new Set(ids).add(id))

  const toCook = plan.data?.filter((r) => !r.cooked_at) ?? []
  const done = plan.data?.filter((r) => r.cooked_at) ?? []
  const cards = (recipes: PlanData) => (
    <ul className={library.grid}>
      {recipes.map((recipe) => (
        <li key={recipe.id}>
          <RecipeCard
            recipe={recipe}
            showNotes={justCooked.has(recipe.id)}
            onCooked={() => cooked(recipe.id)}
          >
            {/* With no verdict yet, giving one marks it cooked. */}
            {recipe.verdict && (
              <button
                type="button"
                className={styles.again}
                aria-pressed={!!recipe.cooked_at}
                onClick={() => {
                  change.mutate({ cook: recipe.id, cooked: !recipe.cooked_at })
                  if (!recipe.cooked_at) cooked(recipe.id)
                }}
              >
                {recipe.cooked_at ? '✓ Cooked' : 'Cooked again'}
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
        <h1 className={styles.heading}>Plan</h1>
        {plan.isPending && <p className={styles.status}>Loading the plan…</p>}
        {plan.isError && (
          <p role="alert">The plan couldn’t be loaded. Is the API running?</p>
        )}
        {change.isError && <p role="alert">That couldn’t be saved.</p>}
        {plan.data?.length === 0 && (
          <p className={styles.status}>
            Nothing’s planned yet. Add recipes from the{' '}
            <Link to="/">library</Link> with “Add to plan” on their cards, or
            every starred one from its “Starred” view.
          </p>
        )}
        {plan.data && plan.data.length > 0 && (
          <section className={styles.section} aria-labelledby="to-cook">
            <h2 id="to-cook" className={styles.subheading}>
              To cook ({toCook.length})
            </h2>
            {toCook.length > 0 ? (
              cards(toCook)
            ) : (
              <p className={styles.status}>Everything planned is cooked.</p>
            )}
          </section>
        )}
        {done.length > 0 && (
          <section className={styles.section} aria-labelledby="cooked">
            <div className={styles.top}>
              <h2 id="cooked" className={styles.subheading}>
                Cooked ({done.length})
              </h2>
              <button
                type="button"
                onClick={() => change.mutate({ clearCooked: true })}
              >
                Clear cooked
              </button>
            </div>
            {cards(done)}
          </section>
        )}
      </main>
    </>
  )
}
