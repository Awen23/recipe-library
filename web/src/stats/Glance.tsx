import { Link } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import type { StatsResponse } from '../api/generated'
import styles from './Glance.module.css'

interface Props {
  stats: StatsResponse
}

/** The playlist's headline numbers. */
export function Glance({ stats }: Props) {
  const hours = Math.round(stats.video_seconds / 3600)
  return (
    <dl className={styles.glance}>
      <Tile label="videos saved">{stats.videos}</Tile>
      <Tile label="recipes">{stats.recipes}</Tile>
      <Tile label="hours of video">{hours}</Tile>
      <Tile label="cooked" linked>
        <Link
          to="/"
          search={{ cooked: true }}
          aria-label={`${stats.cooked} cooked`}
        >
          {stats.cooked}
        </Link>
      </Tile>
      <Tile label="starred" linked>
        <Link
          to="/"
          search={{ starred: true }}
          aria-label={`${stats.starred} starred`}
        >
          {stats.starred}
        </Link>
      </Tile>
    </dl>
  )
}

function Tile({
  label,
  linked = false,
  children,
}: {
  label: string
  linked?: boolean
  children: ReactNode
}) {
  return (
    <div className={styles.tile}>
      <dt className={styles.label}>
        {label}
        {linked && (
          <span className={styles.arrow} aria-hidden>
            {' '}
            →
          </span>
        )}
      </dt>
      <dd className={styles.value}>{children}</dd>
    </div>
  )
}
