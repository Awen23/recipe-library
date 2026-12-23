import { getRouteApi, Link, Outlet, useMatch } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'

import { Header } from '../Header'
import library from '../library/Library.module.css'
import { AddRecipes } from './AddRecipes'
import type { PlanParams } from './params'
import { type Placed, place, type Section } from './placed'
import styles from './Plan.module.css'
import { PlanCard } from './PlanCard'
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
  // Taking a card off unmounts its menu, so its error is shown here.
  const [openedAt] = useState(Date.now)
  const failed = usePlanFailedSince(openedAt)
  const [shown, setShown] = useState<{ plan?: PlanData; placed: Placed[] }>({
    placed: [],
  })
  if (plan.data && plan.data !== shown.plan) {
    setShown({ plan: plan.data, placed: place(shown.placed, plan.data) })
  }
  const { placed } = shown
  const main = useRef<HTMLElement>(null)
  useKeepFocus(main, placed)

  const params = route.useSearch()
  const navigate = route.useNavigate()
  const changeParams = (changes: PlanParams) =>
    navigate({
      search: (previous) => ({ ...previous, ...changes }),
      replace: true,
      resetScroll: false,
    })

  const empty = !!plan.data && placed.length === 0
  // Open while nothing's planned, and kept open as the first are added.
  const addingOpen = params.add ?? empty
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

  const within = (section: Section) =>
    placed.filter((p) => p.section === section)
  const shopped = within('shopped')
  const toShopFor = within('to-shop-for')
  const cooked = within('cooked')
  const allCooked = placed.length > 0 && placed.every((p) => p.recipe.cooked_at)
  // Said only when there's a difference to tell.
  const mixed = shopped.length > 0 && toShopFor.length > 0

  return (
    <>
      <Header />
      <main className={library.page} ref={main}>
        <h1 className={styles.heading} tabIndex={-1}>
          Plan
        </h1>
        {plan.isPending && <p className={styles.status}>Loading the plan…</p>}
        {plan.isError && (
          <p role="alert">The plan couldn’t be loaded. Is the API running?</p>
        )}
        {failed && <p role="alert">A change to the plan couldn’t be saved.</p>}
        {empty && (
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
        {allCooked && (
          <p className={styles.status}>Everything planned is cooked.</p>
        )}
        {mixed ? (
          <>
            <Cards heading="Shopped for" placed={shopped} />
            <Cards heading="Still to shop for" placed={toShopFor} />
          </>
        ) : (
          <Cards heading="To cook" placed={[...shopped, ...toShopFor]} />
        )}
        {cooked.length > 0 && (
          <details className={styles.section}>
            <summary className={styles.subheading}>
              Cooked ({cooked.length})
            </summary>
            <CardGrid placed={cooked} />
            <button
              type="button"
              className={styles.clear}
              onClick={() => change.mutate({ clearCooked: true })}
            >
              Clear cooked
            </button>
          </details>
        )}
      </main>
      <Outlet />
    </>
  )
}

function Cards({ heading, placed }: { heading: string; placed: Placed[] }) {
  if (placed.length === 0) return null
  const id = heading.toLowerCase().replaceAll(' ', '-')
  return (
    <section className={styles.section} aria-labelledby={id}>
      <h2 id={id} className={styles.subheading}>
        {heading}
      </h2>
      <CardGrid placed={placed} />
    </section>
  )
}

function CardGrid({ placed }: { placed: Placed[] }) {
  return (
    <ul className={library.grid}>
      {placed.map(({ recipe, takenOff }) => (
        <li key={recipe.id} data-recipe={recipe.id}>
          {takenOff ? (
            <TakenOff recipe={recipe} />
          ) : (
            <PlanCard recipe={recipe} />
          )}
        </li>
      ))}
    </ul>
  )
}

/** In the place of a card taken off, until I leave the page. */
function TakenOff({ recipe }: Pick<Placed, 'recipe'>) {
  const change = useChangePlan()
  return (
    <div className={styles.takenOff}>
      <p role="status">{recipe.name} is off the plan.</p>
      <button
        type="button"
        data-undo
        aria-label={`Undo taking off ${recipe.name}`}
        onClick={() => change.mutate({ restore: recipe })}
      >
        Undo
      </button>
    </div>
  )
}

/** When what I tapped goes (a card taken off or put back, or moved from the
 * cooked ones), keep focus on that recipe. */
function useKeepFocus(
  page: React.RefObject<HTMLElement | null>,
  placed: Placed[],
) {
  const last = useRef<string>(undefined)
  useEffect(() => {
    const main = page.current
    if (!main) return
    const remember = (event: FocusEvent) => {
      const at = (event.target as HTMLElement).closest<HTMLElement>(
        '[data-recipe]',
      )
      last.current = at?.dataset.recipe
    }
    main.addEventListener('focusin', remember)
    return () => main.removeEventListener('focusin', remember)
  }, [page])
  useEffect(() => {
    // Only when focus was lost, not while it's elsewhere, such as in a dialog.
    if (!last.current || document.activeElement !== document.body) return
    page.current
      ?.querySelector<HTMLElement>(
        `[data-recipe="${last.current}"] :is(select, [data-undo])`,
      )
      ?.focus()
  }, [page, placed])
}
