import { getRouteApi } from '@tanstack/react-router'
import { type ReactNode, useCallback } from 'react'

import type { Interest, StatsResponse, Verdict } from '../api/generated'
import { Header } from '../Header'
import { interestLabels, verdictLabels } from '../recipes/labels'
import { CookedRing } from './CookedRing'
import { Donut, type Part } from './Donut'
import { Glance } from './Glance'
import type { StatsParams } from './params'
import styles from './Stats.module.css'
import { useStats } from './useStats'

const route = getRouteApi('/stats')

/** What my saved playlist and ratings add up to. */
export function Stats() {
  const params = route.useSearch()
  const navigate = route.useNavigate()
  const stats = useStats(params)
  const change = useCallback(
    (changes: Partial<StatsParams>) =>
      navigate({ search: (previous) => ({ ...previous, ...changes }) }),
    [navigate],
  )

  return (
    <>
      <Header />
      <main className={styles.page}>
        <h1 className={styles.heading}>Stats</h1>
        {stats.isPending && <p className={styles.status}>Counting…</p>}
        {stats.isError && (
          <p role="alert">The stats couldn’t be loaded. Is the API running?</p>
        )}
        {stats.data && (
          <div className={styles.content} aria-busy={stats.isPlaceholderData}>
            <Glance stats={stats.data} />
            <div className={styles.cards}>
              <Card title="Cooked so far" wide>
                <CookedRing
                  cooked={stats.data.cooked}
                  counted={stats.data.counted}
                  params={params}
                  onChange={change}
                />
              </Card>
              <Card title="Interest">
                <Donut parts={interestParts(stats.data)} noun="recipes" />
              </Card>
              <Card title="Verdicts">
                <Donut parts={verdictParts(stats.data)} noun="cooked" />
              </Card>
            </div>
          </div>
        )}
      </main>
    </>
  )
}

function Card({
  title,
  wide = false,
  children,
}: {
  title: string
  wide?: boolean
  children: ReactNode
}) {
  return (
    <section className={wide ? `${styles.card} ${styles.wide}` : styles.card}>
      <h2 className={styles.title}>{title}</h2>
      {children}
    </section>
  )
}

const INTEREST_COLORS: Record<Interest, string> = {
  want_to_cook: 'var(--chart-want)',
  curious: 'var(--chart-curious)',
  not_for_me: 'var(--chart-not-for-me)',
}

function interestParts(stats: StatsResponse): Part[] {
  const rated = stats.interests.reduce((sum, { count }) => sum + count, 0)
  return [
    ...stats.interests.map(({ interest, count }) => ({
      key: interest,
      label: interestLabels[interest],
      count,
      color: INTEREST_COLORS[interest],
      search: { interest: [interest] },
    })),
    {
      key: 'unrated',
      label: 'Not rated yet',
      count: stats.unrated,
      color: 'var(--chart-unrated)',
      search: { rated: false },
    },
    // The rest were given a verdict without an interest first.
    {
      key: 'cooked',
      label: 'Cooked, no interest set',
      count: stats.recipes - rated - stats.unrated,
      color: 'var(--chart-cooked-only)',
    },
  ]
}

const VERDICT_COLORS: Record<Verdict, string> = {
  regularly: 'var(--chart-regularly)',
  once_in_a_while: 'var(--chart-once)',
  special_occasion: 'var(--chart-special)',
  with_changes: 'var(--chart-with-changes)',
  not_again: 'var(--chart-not-again)',
}

function verdictParts(stats: StatsResponse): Part[] {
  return stats.verdicts.map(({ verdict, count }) => ({
    key: verdict,
    label: verdictLabels[verdict],
    count,
    color: VERDICT_COLORS[verdict],
    search: { verdict: [verdict] },
  }))
}
