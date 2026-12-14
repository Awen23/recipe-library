import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'

import type { MonthCountResponse } from '../api/generated'
import { count } from './format'
import styles from './Stats.module.css'
import { tooltipStyle } from './tooltip'

const AXIS_TICK = { fill: 'var(--muted)', fontSize: 12 }

/** How many videos I saved each month, with the busiest picked out. */
export function SavingOverTime({ months }: { months: MonthCountResponse[] }) {
  if (months.length === 0)
    return <p className={styles.note}>No video says when it was saved.</p>

  const most = Math.max(...months.map(({ videos }) => videos))
  const busiest = months.filter(({ videos }) => videos === most)
  // A tick each quarter, so the labels don't crowd; each month when that's
  // too few.
  const quarters = months
    .map(({ month }) => month)
    .filter((month) => ['01', '04', '07', '10'].includes(month.slice(5)))
  const ticks =
    quarters.length >= 2 ? quarters : months.map(({ month }) => month)

  return (
    <>
      <p className={styles.takeaway}>
        {busiestSentence(busiest)} A typical month has{' '}
        {count(typical(months), 'video')}.
      </p>
      {/* The table below says the same in words. */}
      <div aria-hidden>
        <BarChart
          responsive
          data={months}
          style={{ width: '100%', height: 200 }}
          margin={{ top: 8, right: 0, bottom: 0, left: 0 }}
          accessibilityLayer={false}
        >
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="month"
            ticks={ticks}
            tickFormatter={(month: string) => tickLabel(month, ticks[0])}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={{ stroke: 'var(--border)' }}
          />
          <YAxis
            width={28}
            allowDecimals={false}
            tick={AXIS_TICK}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip
            {...tooltipStyle}
            cursor={{ fill: 'var(--chart-track)' }}
            labelFormatter={(month) => monthName(String(month))}
            formatter={(videos) => [count(Number(videos), 'video')]}
          />
          <Bar dataKey="videos" radius={[4, 4, 0, 0]}>
            {months.map((month) => (
              <Cell
                key={month.month}
                fill={
                  busiest.includes(month)
                    ? 'var(--chart-bar)'
                    : 'var(--chart-bar-quiet)'
                }
              />
            ))}
          </Bar>
        </BarChart>
      </div>
      <details className={styles.table}>
        <summary>As a table</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">Month</th>
              <th scope="col">Videos saved</th>
            </tr>
          </thead>
          <tbody>
            {months.map(({ month, videos }) => (
              <tr key={month}>
                <th scope="row">{monthName(month)}</th>
                <td>{videos}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </>
  )
}

/** Which month I saved most in, or which months when they tie. */
function busiestSentence(busiest: MonthCountResponse[]): string {
  const saved = `${count(busiest[0].videos, 'video')} saved`
  if (busiest.length === 1)
    return `My busiest month was ${monthName(busiest[0].month)}, with ${saved}.`
  const names =
    busiest.length <= 3
      ? LIST.format(busiest.map(({ month }) => monthName(month)))
      : `${busiest.length} months`
  return `My busiest months were ${names}, with ${saved} in each.`
}

/** The median month's videos. */
function typical(months: MonthCountResponse[]): number {
  const counts = months.map(({ videos }) => videos).sort((a, b) => a - b)
  const middle = Math.floor(counts.length / 2)
  const median =
    counts.length % 2
      ? counts[middle]
      : Math.round((counts[middle - 1] + counts[middle]) / 2)
  return median
}

const LIST = new Intl.ListFormat('en-GB')
const LONG = new Intl.DateTimeFormat('en-GB', {
  month: 'long',
  year: 'numeric',
  timeZone: 'UTC',
})
const SHORT = new Intl.DateTimeFormat('en-GB', {
  month: 'short',
  timeZone: 'UTC',
})

function toDate(month: string): Date {
  const [year, number] = month.split('-').map(Number)
  return new Date(Date.UTC(year, number - 1))
}

/** "2026-01" as "January 2026". */
function monthName(month: string): string {
  return LONG.format(toDate(month))
}

/** "Jan ’26" where a year starts or the axis does, else "Apr". */
function tickLabel(month: string, first: string | undefined): string {
  const name = SHORT.format(toDate(month))
  return month.endsWith('-01') || month === first
    ? `${name} ’${month.slice(2, 4)}`
    : name
}
