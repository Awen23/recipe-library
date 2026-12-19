import { getRouteApi, Link, Outlet, useMatch } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { Header } from '../Header'
import { RecipeCard } from '../library/RecipeCard'
import library from '../library/Library.module.css'
import { AddRecipes } from './AddRecipes'
import type { PlanParams } from './params'
import styles from './Plan.module.css'
import {
  type Plan as PlanData,
  useChangePlan,
  usePlan,
  usePlanFailedSince,
} from './usePlan'

const route = getRouteApi('/plan')

/** What I'm going to cook, and what I've cooked since it was planned. */
export function Plan() {
  const plan = usePlan()
  const change = useChangePlan()
  // Taking a card off unmounts its button, so its error is shown here.
  const [openedAt] = useState(Date.now)
  const failed = usePlanFailedSince(openedAt)
  // Each card stays in the list it was first shown in until I come back, so
  // nothing jumps (or loses focus) as it's cooked: whether it was cooked then.
  // One taken off is forgotten, so it's placed afresh if it's put back.
  const [placed, setPlaced] = useState<ReadonlyMap<number, boolean>>(new Map())
  const ids = new Set(plan.data?.map((r) => r.id))
  const unplaced = plan.data?.filter((r) => !placed.has(r.id)) ?? []
  const gone = plan.data && [...placed.keys()].some((id) => !ids.has(id))
  if (unplaced.length > 0 || gone) {
    setPlaced(
      new Map([
        ...[...placed].filter(([id]) => ids.has(id)),
        ...unplaced.map((r) => [r.id, !!r.cooked_at] as const),
      ]),
    )
  }
  // "Cooked again" brings up the notes box, as a verdict does.
  const [againIds, setAgainIds] = useState<ReadonlySet<number>>(new Set())

  const params = route.useSearch()
  const navigate = route.useNavigate()
  const changeParams = (changes: PlanParams) =>
    navigate({
      search: (previous) => ({ ...previous, ...changes }),
      replace: true,
      resetScroll: false,
    })

  const data = plan.data ?? []
  // Open while nothing's planned, and kept open as the first are added.
  const addingOpen = params.add ?? data.length === 0
  const empty = plan.data?.length === 0
  // Navigating goes to /plan, which would close a recipe open over the page.
  const recipeOpen = !!useMatch({
    from: '/plan/recipes/$id',
    shouldThrow: false,
  })
  useEffect(() => {
    if (empty && params.add === undefined && !recipeOpen) {
      void navigate({
        search: (previous) => ({ ...previous, add: true }),
        replace: true,
      })
    }
  }, [empty, params.add, recipeOpen, navigate])
  const left = data.filter((r) => !r.cooked_at).length
  const anyCooked = data.length > left
  const firstToCook = data.filter((r) => placed.get(r.id) === false)
  const firstCooked = data.filter((r) => placed.get(r.id) === true)
  const cards = (recipes: PlanData) => (
    <ul className={library.grid}>
      {recipes.map((recipe) => (
        <li key={recipe.id}>
          <RecipeCard
            over="/plan"
            recipe={recipe}
            headingLevel={3}
            showNotes={againIds.has(recipe.id)}
          >
            {!recipe.cooked_at && (
              <span className={styles.shop}>
                {recipe.shopped_at ? 'Shopped' : 'To shop for'}
              </span>
            )}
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
          <div className={styles.actions}>
            {left > 0 && <Link to="/shopping">Shopping list</Link>}
            {anyCooked && (
              <button
                type="button"
                onClick={() => change.mutate({ clearCooked: true })}
              >
                Clear cooked
              </button>
            )}
          </div>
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
            onToggle={(event) => {
              const { open } = event.currentTarget
              if (open !== addingOpen) void changeParams({ add: open })
            }}
          >
            <summary className={styles.summary}>Add recipes</summary>
            {/* Only while open, so a closed one fetches nothing. */}
            {addingOpen && (
              <div className={styles.addBody}>
                <AddRecipes
                  search={params.find ?? ''}
                  onSearch={(find) =>
                    void changeParams({ find: find || undefined })
                  }
                />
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
      <Outlet />
    </>
  )
}
