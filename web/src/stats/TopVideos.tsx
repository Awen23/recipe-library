import { Link } from '@tanstack/react-router'

import type { CookedVideoResponse } from '../api/generated'
import { ExternalLink } from '../recipes/ExternalLink'
import { verdictLabels } from '../recipes/labels'
import { watchUrl } from '../recipes/youtube'
import { VERDICT_COLORS } from './colors'
import styles from './TopVideos.module.css'

/** The videos I've cooked most from, each with its recipes and verdicts. */
export function TopVideos({ videos }: { videos: CookedVideoResponse[] }) {
  if (videos.length === 0)
    return <p>Once I’ve cooked a recipe, its video shows here.</p>

  return (
    <ol className={styles.videos}>
      {videos.map((video) => (
        <Video key={video.id} video={video} />
      ))}
    </ol>
  )
}

function Video({ video }: { video: CookedVideoResponse }) {
  const cooked = video.recipes.filter((recipe) => recipe.verdict).length
  const watch = watchUrl(video.id, null)
  return (
    <li className={styles.video}>
      {/* A second way to the video, so it's left out of tabbing. */}
      <a
        href={watch}
        target="_blank"
        rel="noreferrer"
        tabIndex={-1}
        aria-hidden
      >
        <img
          className={styles.thumbnail}
          src={video.thumbnail_url}
          alt=""
          loading="lazy"
        />
      </a>
      <div className={styles.body} title={video.title}>
        <ExternalLink
          className={styles.title}
          href={watch}
          hiddenText="on YouTube"
        >
          {video.title}
        </ExternalLink>
        <span className={styles.meta}>{video.channel}</span>
        <details className={styles.recipes}>
          <summary>
            {/* A dot each, in its verdict's colour; the list says which. */}
            <span className={styles.dots} aria-hidden>
              {video.recipes.map((recipe) => (
                <span
                  key={recipe.id}
                  className={styles.dot}
                  data-cooked={recipe.verdict !== null}
                  style={
                    recipe.verdict
                      ? { background: VERDICT_COLORS[recipe.verdict] }
                      : undefined
                  }
                />
              ))}
            </span>
            {cooked} of {video.recipes.length} cooked{' '}
            <span className={styles.more}>See recipes</span>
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
