import type { ReactNode } from 'react'

import type { RecipeSummaryResponse } from '../api/generated'
import { usePlaying } from './usePlaying'
import styles from './VideoPlayer.module.css'
import { embedUrl, formatTime, thumbnailSrcSet } from './youtube'

interface Props {
  recipe: Pick<
    RecipeSummaryResponse,
    'name' | 'video_id' | 'thumbnail_url' | 'start_seconds'
  >
  sizes: string
  className?: string
  /** Over the thumbnail, such as a link, until it plays. */
  corner?: ReactNode
}

/** The video's thumbnail, with a button that plays it here from the recipe's
 * start. Only for videos whose creator lets other sites play them. */
export function VideoPlayer({ recipe, sizes, className, corner }: Props) {
  const [playing, play] = usePlaying()
  const start = recipe.start_seconds
  return (
    <div
      className={[styles.player, className].filter(Boolean).join(' ')}
      data-playing={playing || undefined}
    >
      {playing ? (
        // Not focused: inside it, Escape would no longer close the dialog.
        <iframe
          className={styles.media}
          src={embedUrl(recipe.video_id, start)}
          title={`${recipe.name} video`}
          allow="autoplay; encrypted-media; picture-in-picture"
          allowFullScreen
          // YouTube's player won't play without knowing the site it's on.
          referrerPolicy="strict-origin-when-cross-origin"
        />
      ) : (
        <>
          <img
            className={styles.media}
            src={recipe.thumbnail_url}
            srcSet={thumbnailSrcSet(recipe.video_id)}
            sizes={sizes}
            alt=""
            loading="lazy"
          />
          <button type="button" className={styles.play} onClick={play}>
            <span className={styles.icon} aria-hidden>
              ▶{start !== null && ` ${formatTime(start)}`}
            </span>
            <span className="visually-hidden">
              Play {recipe.name} here
              {start !== null && `, from ${formatTime(start)}`}
            </span>
          </button>
          {corner}
        </>
      )}
    </div>
  )
}
