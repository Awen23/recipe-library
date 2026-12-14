import { Link } from '@tanstack/react-router'
import { PolarAngleAxis, RadialBar, RadialBarChart } from 'recharts'

import styles from './CookedRing.module.css'
import { percent } from './format'
import type { StatsParams } from './params'
import { useReducedMotion } from './useReducedMotion'

interface Props {
  cooked: number
  counted: number
  params: StatsParams
  onChange: (changes: Partial<StatsParams>) => void
}

const SIZE = 200

/** How many of the recipes I mean to cook I've cooked, and which count. */
export function CookedRing({ cooked, counted, params, onChange }: Props) {
  const reducedMotion = useReducedMotion()

  return (
    <div className={styles.cooked}>
      <div className={styles.chart}>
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
          aria-hidden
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
            isAnimationActive={!reducedMotion}
          />
        </RadialBarChart>
        <p className={styles.total}>
          <span className={styles.share}>{percent(cooked, counted)}</span>
          <span className={styles.noun}>cooked</span>
        </p>
      </div>
      <div className={styles.side}>
        <p className={styles.sentence}>
          <Link to="/" search={{ cooked: true }}>
            {cooked} {cooked === 1 ? 'recipe' : 'recipes'}
          </Link>{' '}
          cooked, of the {counted} I mean to cook.
        </p>
        <fieldset className={styles.choices}>
          <legend>Recipes I mean to cook</legend>
          <p className={styles.hint}>
            Always the ones cooked or that I want to cook; never “not for me”.
          </p>
          <label>
            <input
              type="checkbox"
              checked={params.unrated}
              onChange={(event) => onChange({ unrated: event.target.checked })}
            />{' '}
            Count unrated recipes
          </label>
          <label>
            <input
              type="checkbox"
              checked={params.curious}
              onChange={(event) => onChange({ curious: event.target.checked })}
            />{' '}
            Count curious recipes
          </label>
        </fieldset>
      </div>
    </div>
  )
}
