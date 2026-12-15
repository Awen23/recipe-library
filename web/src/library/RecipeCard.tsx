import { Link, linkOptions } from '@tanstack/react-router'
import { type ReactNode, useState } from 'react'

import type { RecipeSummaryResponse } from '../api/generated'
import { PlanToggle } from '../plan/PlanToggle'
import { RatingControls } from '../recipes/RatingControls'
import { NotesBox } from '../recipes/RecipeNotes'
import { VideoPlayer } from '../recipes/VideoPlayer'
import { WatchLink } from '../recipes/WatchLink'
import { thumbnailSrcSet } from '../recipes/youtube'
import styles from './RecipeCard.module.css'

const THUMBNAIL_SIZES = '(width < 36rem) 8rem, 20rem'

interface Props {
  recipe: RecipeSummaryResponse
  /** Show the notes box, as if a verdict had just been given here. */
  showNotes?: boolean
  /** Called when a verdict is chosen. */
  onCooked?: () => void
  /** More buttons, beside the verdict. */
  children?: ReactNode
  /** 3 under a page's own section headings. */
  headingLevel?: 2 | 3
}

export function RecipeCard({
  recipe,
  showNotes,
  onCooked,
  children,
  headingLevel = 2,
}: Props) {
  const Heading = `h${headingLevel}` as const
  // Notes come up once I say I've cooked it, and stay while the card is shown.
  const [cooked, setCooked] = useState(false)
  // Opened over the list, keeping its search and the place scrolled to.
  const details = linkOptions({
    to: '/recipes/$id',
    params: { id: recipe.id },
    search: true,
    resetScroll: false,
  })
  // On the thumbnail, so it takes no row of its own.
  // A video that plays here shows its start on the play button.
  const youtube = (
    <WatchLink
      className={styles.youtube}
      recipe={recipe}
      short={recipe.embeddable ? 'plain' : 'timed'}
    />
  )
  return (
    <article
      className={styles.card}
      data-interest={recipe.interest ?? undefined}
    >
      {recipe.embeddable ? (
        <VideoPlayer
          className={styles.thumbnail}
          recipe={recipe}
          sizes={THUMBNAIL_SIZES}
          corner={youtube}
        />
      ) : (
        <div className={styles.media}>
          {/* A second way to the same recipe, so it's left out of tabbing. */}
          <Link {...details} className={styles.still} tabIndex={-1} aria-hidden>
            <img
              className={styles.thumbnail}
              src={recipe.thumbnail_url}
              srcSet={thumbnailSrcSet(recipe.video_id)}
              sizes={THUMBNAIL_SIZES}
              alt=""
              loading="lazy"
            />
          </Link>
          {youtube}
        </div>
      )}
      <div className={styles.body}>
        <Heading className={styles.name}>
          <Link {...details}>{recipe.name}</Link>
        </Heading>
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
          onCooked={() => {
            setCooked(true)
            onCooked?.()
          }}
        >
          <PlanToggle recipe={recipe} compact />
          {children}
        </RatingControls>
        {(cooked || showNotes) && <NotesBox recipe={recipe} />}
      </div>
    </article>
  )
}
