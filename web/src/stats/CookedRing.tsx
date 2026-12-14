import { Link } from '@tanstack/react-router'
import { useState } from 'react'
import { PolarAngleAxis, RadialBar, RadialBarChart } from 'recharts'

import styles from './CookedRing.module.css'
import { count, percent } from './format'
import type { StatsParams } from './params'

interface Props {
  cooked: number
  counted: number
  params: StatsParams
  onChange: (changes: Partial<StatsParams>) => void
}

const SIZE = 180

/** How many of the recipes I mean to cook I've cooked, and which count. */
export function CookedRing({ cooked, counted, params, onChange }: Props) {
  // Open when the URL changed what counts, so the reason for the numbers shows.
  const [startOpen] = useState(() => params.curious || !params.unrated)
  return (
    <div className={styles.cooked}>
      <div className={styles.chart}>
        {/* The sentence below says the same in words, with a link. */}
        <div aria-hidden>
          <RadialBarChart
            width={SIZE}
            height={SIZE}
            data={[{ cooked }]}
            innerRadius="78%"
            outerRadius="100%"
            startAngle={90}
            endAngle={-270}
            barSize={18}
            accessibilityLayer={false}
          >
            <PolarAngleAxis
              type="number"
              domain={[0, counted || 1]}
              tick={false}
            />
            <RadialBar
              dataKey="cooked"
              background={{ fill: 'var(--chart-track)' }}
              fill="var(--chart-cooked)"
              cornerRadius={9}
            />
          </RadialBarChart>
        </div>
        <p className={styles.total}>
          <span className={styles.share}>{percent(cooked, counted)}</span>
          <span className={styles.noun}>cooked</span>
        </p>
      </div>
      <p className={styles.sentence}>
        <Link to="/" search={{ cooked: true }}>
          {count(cooked, 'recipe')}
        </Link>{' '}
        cooked, of the {counted} I mean to cook.
      </p>
      <details className={styles.choices} open={startOpen}>
        <summary>What counts</summary>
        <p className={styles.hint}>
          Recipes I’ve cooked or want to cook, never “not for me”. Also:
        </p>
        <label>
          <input
            type="checkbox"
            checked={params.unrated}
            onChange={(event) => onChange({ unrated: event.target.checked })}
          />{' '}
          Recipes I haven’t rated
        </label>
        <label>
          <input
            type="checkbox"
            checked={params.curious}
            onChange={(event) => onChange({ curious: event.target.checked })}
          />{' '}
          Curious recipes
        </label>
      </details>
    </div>
  )
}
