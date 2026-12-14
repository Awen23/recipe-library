import type { CSSProperties, ReactNode } from 'react'

import styles from './BarList.module.css'

export interface BarItem {
  key: string
  label: string
  value: ReactNode
  share: number // the bar's length, from 0 to 1
  detail?: ReactNode
}

interface Props {
  items: BarItem[]
  color: string // a CSS colour, such as var(--chart-bar)
  ordered?: boolean // a ranking, read out as one
  track?: boolean // shows the whole each bar is a share of
}

/** Labelled bars in plain HTML, so names never collide and the text reads as
 * a list. */
export function BarList({
  items,
  color,
  ordered = false,
  track = false,
}: Props) {
  const List = ordered ? 'ol' : 'ul'
  return (
    <List
      role="list" // kept, though the markers are hidden (VoiceOver drops it)
      className={styles.list}
      style={{ '--bar': color } as CSSProperties}
    >
      {items.map((item) => (
        <li key={item.key} className={styles.item}>
          <span className={styles.label}>{item.label}</span>
          <span className={styles.value}>{item.value}</span>
          <span
            className={track ? `${styles.track} ${styles.whole}` : styles.track}
            aria-hidden
          >
            <span
              className={styles.bar}
              style={{ width: `${item.share * 100}%` }}
            />
          </span>
          {item.detail && <span className={styles.detail}>{item.detail}</span>}
        </li>
      ))}
    </List>
  )
}
