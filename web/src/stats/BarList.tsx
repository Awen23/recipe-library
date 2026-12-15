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
}

/** Labelled bars in plain HTML, so names never collide and the text reads as
 * a list. */
export function BarList({ items, color, ordered = false }: Props) {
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
          <span className={styles.track} aria-hidden>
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
