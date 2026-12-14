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
      <Tile label="cooked">
        <Link to="/" search={{ cooked: true }}>
          {stats.cooked}
        </Link>
      </Tile>
      <Tile label="starred">
        <Link to="/" search={{ starred: true }}>
          {stats.starred}
        </Link>
      </Tile>
    </dl>
  )
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className={styles.tile}>
      <dt className={styles.label}>{label}</dt>
      <dd className={styles.value}>{children}</dd>
    </div>
  )
}
