import { useQueryClient } from '@tanstack/react-query'
import { getRouteApi, useRouter } from '@tanstack/react-router'
import { useEffect, useId, useRef, useState } from 'react'

import { ApiError } from '../api/fetch'
import type { LineResponse, RecipeDetailsResponse } from '../api/generated'
import { CookMenu } from '../plan/CookMenu'
import { PlanToggle } from '../plan/PlanToggle'
import { usePlan } from '../plan/usePlan'
import { RateMenu } from './RateMenu'
import { RecipeNotes } from './RecipeNotes'
import styles from './RecipeDetails.module.css'
import { recipeKeys } from './recipeKeys'
import { useRecipe } from './useRecipe'
import { draftOf } from './ingredientDrafts'
import { ExternalLink } from './ExternalLink'
import { StarButton } from './StarButton'
import { VideoPlayer } from './VideoPlayer'
import { WatchLink } from './WatchLink'
import { WriteIngredients } from './WriteIngredients'

const libraryRecipe = getRouteApi('/_library/recipes/$id')
const planRecipe = getRouteApi('/plan/recipes/$id')
const shoppingRecipe = getRouteApi('/shopping/recipes/$id')
const statsRecipe = getRouteApi('/stats/recipes/$id')

/** A recipe opened over the library. */
export function LibraryRecipe() {
  return <RecipeDetails id={libraryRecipe.useParams().id} over="/" />
}

/** A recipe opened over the plan. */
export function PlanRecipe() {
  return <RecipeDetails id={planRecipe.useParams().id} over="/plan" />
}

/** A recipe opened over the shopping list. */
export function ShoppingRecipe() {
  return <RecipeDetails id={shoppingRecipe.useParams().id} over="/shopping" />
}

/** A recipe opened over the stats. */
export function StatsRecipe() {
  const queryClient = useQueryClient()
  // The stats stay shown behind it, so once it's closed they're counted again
  // if rating it here made them out of date.
  useEffect(
    () => () =>
      void queryClient.refetchQueries({
        queryKey: recipeKeys.allStats(),
        type: 'active',
        predicate: (query) => query.state.isInvalidated,
      }),
    [queryClient],
  )
  return <RecipeDetails id={statsRecipe.useParams().id} over="/stats" />
}

interface Props {
  id: number
  /** The page it's opened over, kept behind it. */
  over: '/' | '/plan' | '/shopping' | '/stats'
}

/** A recipe's ingredients and method, in a dialog over a page. */
function RecipeDetails({ id, over }: Props) {
  const recipe = useRecipe(id)
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()
  const router = useRouter()

  // Modal, so focus stays inside it.
  useEffect(() => {
    dialog.current?.showModal()
  }, [])

  const name = recipe.data?.name
  useEffect(() => {
    if (!name) return
    const before = document.title
    document.title = name
    return () => {
      document.title = before
    }
  }, [name])

  // Closed first, so focus goes back to the link that opened it. Opened from
  // its page, it then goes back there, so Back won't reopen it.
  const close = () => {
    dialog.current?.close()
    if (router.history.canGoBack()) router.history.back()
    else
      router.navigate({
        to: over,
        search: true,
        replace: true,
        resetScroll: false,
      })
  }

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={title}
      // Escape. Its close event isn't used: browsers may delay it in a hidden tab.
      onCancel={(event) => {
        event.preventDefault()
        close()
      }}
      // A click on the backdrop lands on the dialog itself.
      onClick={(event) => {
        if (event.target === event.currentTarget) close()
      }}
    >
      <div className={styles.top}>
        <h2 id={title} className={styles.name}>
          {name ?? (recipe.isPending ? 'Loading recipe…' : 'Recipe')}
        </h2>
        <button type="button" onClick={close}>
          Close
        </button>
      </div>
      <div className={styles.body}>
        {recipe.isError ? (
          <p role="alert">{errorText(recipe.error)}</p>
        ) : (
          recipe.data && <Details recipe={recipe.data} />
        )}
      </div>
    </dialog>
  )
}

function errorText(error: Error): string {
  // The API refuses an ID that isn't a number, and has no recipe for others.
  return error instanceof ApiError && [404, 422].includes(error.status)
    ? 'There’s no recipe with this ID.'
    : 'The recipe couldn’t be loaded. Is the API running?'
}

function Details({ recipe }: { recipe: RecipeDetailsResponse }) {
  const plan = usePlan((plan) => plan.find((r) => r.id === recipe.id) ?? null)
  return (
    <>
      {recipe.embeddable ? (
        <VideoPlayer className={styles.video} recipe={recipe} sizes="40rem" />
      ) : (
        <img className={styles.thumbnail} src={recipe.thumbnail_url} alt="" />
      )}
      <p className={styles.muted}>
        {recipe.channel} ·{' '}
        <WatchLink className={styles.watch} recipe={recipe} />
      </p>
      <div className={styles.rating}>
        {plan.data ? (
          <CookMenu recipe={plan.data} canTakeOff={false} />
        ) : (
          <RateMenu recipe={recipe} disabled={plan.isPending} />
        )}
        <div className={styles.actions}>
          <PlanToggle key={recipe.id} recipe={recipe} look="page" />
          <StarButton recipe={recipe} />
        </div>
        <RecipeNotes key={recipe.id} recipe={recipe} />
      </div>
      <Ingredients key={recipe.id} recipe={recipe} />
      {recipe.method && (
        <>
          <h3>Method</h3>
          <Lines lines={recipe.method} ordered />
        </>
      )}
    </>
  )
}

/** The ingredients, or where to write them when none came with the video. */
function Ingredients({ recipe }: { recipe: RecipeDetailsResponse }) {
  // One I'd started changing opens where I left it.
  const [writing, setWriting] = useState<boolean | 'done'>(
    recipe.ingredients_by_me && draftOf(recipe.id) !== null,
  )
  const done = () => setWriting('done')
  if (!recipe.ingredients) {
    return (
      <>
        <h3>Ingredients</h3>
        <p className={styles.muted}>
          No list was found with the video. <Source recipe={recipe} /> Write one
          here for your shopping list.
        </p>
        <WriteIngredients recipe={recipe} onDone={done} />
      </>
    )
  }
  return (
    <>
      <h3>Ingredients</h3>
      {writing === true ? (
        <WriteIngredients recipe={recipe} onDone={done} />
      ) : (
        <>
          <Lines lines={recipe.ingredients} />
          {recipe.ingredients_by_me ? (
            <button
              type="button"
              className={styles.edit}
              // Takes focus from the button that saved them.
              autoFocus={writing === 'done'}
              onClick={() => setWriting(true)}
            >
              Edit ingredients
            </button>
          ) : (
            <Source recipe={recipe} />
          )}
        </>
      )}
    </>
  )
}

/** Lines as written. Notes (tips, footnotes) are set apart and left unnumbered. */
function Lines({
  lines,
  ordered = false,
}: {
  lines: LineResponse[]
  ordered?: boolean
}) {
  const List = ordered ? 'ol' : 'ul'
  return (
    <List className={styles.lines}>
      {lines.map((line, index) => (
        <li key={index} className={line.note ? styles.note : undefined}>
          {line.text}
        </li>
      ))}
    </List>
  )
}

/** Where the lines came from, or for a recipe without them, where to look. */
function Source({ recipe }: { recipe: RecipeDetailsResponse }) {
  if (recipe.source === 'link' && recipe.source_url) {
    const site = (
      <ExternalLink href={recipe.source_url}>
        {hostname(recipe.source_url)}
      </ExternalLink>
    )
    return recipe.ingredients ? (
      <span className={styles.source}>
        From {site}, linked in the description.
      </span>
    ) : (
      <>Try {site}, linked in the description.</>
    )
  }
  if (!recipe.ingredients) return null
  return (
    <span className={styles.source}>
      {recipe.source === 'comment'
        ? 'From a comment on the video.'
        : 'From the video’s description.'}
    </span>
  )
}

function hostname(url: string): string {
  return URL.canParse(url) ? new URL(url).hostname : url
}
