import { Link } from '@tanstack/react-router'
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

/** How many of the recipes I mean to cook I've cooked, and which count: those
 * cooked or wanted always, never "not for me", and the rest as chosen. */
export function CookedRing({ cooked, counted, params, onChange }: Props) {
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
        {counted === 0 ? (
          'No recipe is marked to cook yet.'
        ) : (
          <>
            <Link to="/" search={{ cooked: true }}>
              I’ve cooked {cooked}
            </Link>{' '}
            of the {count(counted, 'recipe')} I mean to cook.
            {counted > cooked && <> {counted - cooked} to go.</>}
          </>
        )}
      </p>
      <fieldset className={styles.choices}>
        <legend>Also count</legend>
        <label>
          <input
            type="checkbox"
            checked={params.unrated}
            onChange={(event) => onChange({ unrated: event.target.checked })}
          />
          Not rated yet
        </label>
        <label>
          <input
            type="checkbox"
            checked={params.curious}
            onChange={(event) => onChange({ curious: event.target.checked })}
          />
          Curious
        </label>
        <p className={styles.always}>
          Cooked and “want to cook” always count; “not for me” never does.
        </p>
      </fieldset>
    </div>
  )
}
