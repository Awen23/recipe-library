import { Link, useNavigate } from '@tanstack/react-router'
import { Cell, Pie, PieChart, Tooltip } from 'recharts'

import type { LibraryParams } from '../library/params'
import styles from './Donut.module.css'
import { percent } from './format'
import { useReducedMotion } from './useReducedMotion'

/** One slice: its share of the whole, and the library's list of those recipes. */
export interface Part {
  key: string
  label: string
  count: number
  color: string // a CSS colour, such as var(--chart-want)
  search?: Partial<LibraryParams> // none when the library can't list them
}

interface Props {
  parts: Part[]
  /** What the number in the middle counts, such as "recipes". */
  noun: string
}

const SIZE = 200

/** A whole split into parts, each a slice. The legend says the same in words,
 * and its links open each part in the library. */
export function Donut({ parts, noun }: Props) {
  const navigate = useNavigate()
  const reducedMotion = useReducedMotion()
  const total = parts.reduce((sum, part) => sum + part.count, 0)
  const shown = parts.filter((part) => part.count > 0)

  return (
    <div className={styles.donut}>
      {/* The legend below is what screen readers and the keyboard use. */}
      <div className={styles.chart} aria-hidden>
        <PieChart width={SIZE} height={SIZE} accessibilityLayer={false}>
          <Pie
            data={shown}
            dataKey="count"
            nameKey="label"
            innerRadius="62%"
            outerRadius="100%"
            startAngle={90}
            endAngle={-270}
            paddingAngle={shown.length > 1 ? 1.5 : 0}
            cornerRadius={4}
            stroke="var(--surface)"
            strokeWidth={2}
            isAnimationActive={!reducedMotion}
            onClick={(_, index) => {
              const { search } = shown[index]
              if (search) void navigate({ to: '/', search })
            }}
          >
            {shown.map((part) => (
              <Cell
                key={part.key}
                fill={part.color}
                className={part.search ? styles.link : undefined}
              />
            ))}
          </Pie>
          <Tooltip
            formatter={(value) => [`${value} ${noun}`]}
            contentStyle={{
              background: 'var(--surface)',
              border: '1px solid var(--border)',
              borderRadius: '0.5rem',
              color: 'var(--text)',
            }}
            itemStyle={{ color: 'var(--text)' }}
          />
        </PieChart>
        <p className={styles.total}>
          <span className={styles.number}>{total}</span>
          <span className={styles.noun}>{noun}</span>
        </p>
      </div>
      <ul className={styles.legend}>
        {parts.map((part) => (
          <li key={part.key}>
            <LegendItem part={part} share={percent(part.count, total)} />
          </li>
        ))}
      </ul>
    </div>
  )
}

function LegendItem({ part, share }: { part: Part; share: string }) {
  const content = (
    <>
      <span
        className={styles.swatch}
        style={{ background: part.color }}
        aria-hidden
      />
      <span className={styles.label}>{part.label}</span>
      <span className={styles.count}>{part.count}</span>
      <span className={styles.share}>{share}</span>
    </>
  )
  if (!part.search) return <span className={styles.item}>{content}</span>
  return (
    <Link
      to="/"
      search={part.search}
      className={`${styles.item} ${styles.link}`}
      aria-label={`${part.label}: ${part.count}, ${share}`}
    >
      {content}
    </Link>
  )
}
