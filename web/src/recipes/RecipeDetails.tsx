import { getRouteApi } from '@tanstack/react-router'
import { useEffect, useId, useRef } from 'react'

import { ApiError } from '../api/fetch'
import type { LineResponse, RecipeDetailsResponse } from '../api/generated'
import { RatingControls } from './RatingControls'
import styles from './RecipeDetails.module.css'
import { useRecipe } from './useRecipe'
import { WatchLink } from './WatchLink'

const route = getRouteApi('/_library/recipes/$id')

/** A recipe's ingredients and method, in a dialog over the library. */
export function RecipeDetails() {
  const { id } = route.useParams()
  const navigate = route.useNavigate()
  const recipe = useRecipe(id)
  const dialog = useRef<HTMLDialogElement>(null)
  const title = useId()

  // Modal, so focus stays inside and Escape closes it.
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  // Back to the library, with the same search and filters.
  const close = () => navigate({ to: '/', search: true })

  return (
    <dialog
      ref={dialog}
      className={styles.dialog}
      aria-labelledby={title}
      onClose={close}
    >
      <div className={styles.top}>
        <h2 id={title} className={styles.name}>
          {recipe.data?.name ?? 'Recipe'}
        </h2>
        <button type="button" onClick={close}>
          Close
        </button>
      </div>
      {recipe.isPending ? (
        <p className={styles.muted}>Loading…</p>
      ) : recipe.isError ? (
        <p role="alert">
          {recipe.error instanceof ApiError && recipe.error.status === 404
            ? 'There’s no recipe with this ID.'
            : 'The recipe couldn’t be loaded. Is the API running?'}
        </p>
      ) : (
        <Details recipe={recipe.data} />
      )}
    </dialog>
  )
}

function Details({ recipe }: { recipe: RecipeDetailsResponse }) {
  return (
    <>
      <p className={styles.muted}>
        {recipe.channel} · {recipe.video_title}
      </p>
      <WatchLink className={styles.watch} recipe={recipe} />
      <RatingControls recipe={recipe} />
      <h3>Ingredients</h3>
      {recipe.ingredients ? (
        <Lines lines={recipe.ingredients} />
      ) : (
        <p className={styles.muted}>
          No ingredient list was found. The video may show them.
        </p>
      )}
      {recipe.method && (
        <>
          <h3>Method</h3>
          <Lines lines={recipe.method} ordered />
        </>
      )}
      <Source recipe={recipe} />
    </>
  )
}

/** Lines as written. A note (such as "For the sauce:") heads the lines after it. */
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

function Source({ recipe }: { recipe: RecipeDetailsResponse }) {
  switch (recipe.source) {
    case 'description':
      return <p className={styles.muted}>From the video’s description.</p>
    case 'comment':
      return <p className={styles.muted}>From a comment on the video.</p>
    case 'link':
      return (
        <p className={styles.muted}>
          From{' '}
          <a
            href={recipe.source_url ?? undefined}
            target="_blank"
            rel="noreferrer"
          >
            {recipe.source_url
              ? new URL(recipe.source_url).hostname
              : 'a linked page'}
            <span className="visually-hidden"> (opens in a new tab)</span>
          </a>
          , linked in the description.
        </p>
      )
    default:
      return null
  }
}
