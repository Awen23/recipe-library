import { Link } from '@tanstack/react-router'
import { useState } from 'react'

import type { CookedVideoResponse } from '../api/generated'
import { verdictLabels } from '../recipes/labels'
import { VERDICT_COLORS } from './colors'
import styles from './CookedVideos.module.css'
import { count } from './format'

const FIRST = 12 // shown before "Show all"

/** The videos I've cooked from, most cooked first, each with its recipes. */
export function CookedVideos({ videos }: { videos: CookedVideoResponse[] }) {
  const [all, setAll] = useState(false)
  if (videos.length === 0)
    return <p>Once I’ve cooked a recipe, its video shows here.</p>

  const shown = all ? videos : videos.slice(0, FIRST)
  return (
    <>
      <p className={styles.takeaway}>{takeaway(videos)}</p>
      <ul className={styles.videos}>
        {shown.map((video) => (
          <Video key={video.id} video={video} />
        ))}
      </ul>
      {videos.length > FIRST && (
        <button
          type="button"
          className={styles.more}
          aria-expanded={all}
          onClick={() => setAll(!all)}
        >
          {all ? 'Show fewer' : `Show all ${videos.length}`}
        </button>
      )}
    </>
  )
}

function Video({ video }: { video: CookedVideoResponse }) {
  const cooked = video.recipes.filter((recipe) => recipe.verdict).length
  return (
    <li className={styles.video}>
      <img
        className={styles.thumbnail}
        src={video.thumbnail_url}
        alt=""
        loading="lazy"
      />
      <div className={styles.body}>
        <span className={styles.title} title={video.title}>
          {video.title}
        </span>
        <span className={styles.meta}>{video.channel}</span>
        {/* A dot each, in its verdict's colour; the list below says which. */}
        <span className={styles.dots} aria-hidden>
          {video.recipes.map((recipe) => (
            <span
              key={recipe.id}
              className={styles.dot}
              style={
                recipe.verdict
                  ? { background: VERDICT_COLORS[recipe.verdict] }
                  : undefined
              }
            />
          ))}
        </span>
        <details className={styles.recipes}>
          <summary>
            {cooked} of {video.recipes.length} cooked
          </summary>
          <ul>
            {video.recipes.map((recipe) => (
              <li key={recipe.id}>
                <Link to="/recipes/$id" params={{ id: recipe.id }}>
                  {recipe.name}
                </Link>
                <span className={styles.verdict}>
                  {recipe.verdict
                    ? verdictLabels[recipe.verdict]
                    : 'Not cooked yet'}
                </span>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </li>
  )
}

function takeaway(videos: CookedVideoResponse[]): string {
  const done = videos.filter((video) =>
    video.recipes.every((recipe) => recipe.verdict),
  ).length
  const from = `I’ve cooked from ${count(videos.length, 'video')}`
  if (done === 0) return `${from}.`
  if (done === videos.length) return `${from}, and every recipe in each.`
  return `${from}, and every recipe in ${done} of them.`
}
