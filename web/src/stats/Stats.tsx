import { getRouteApi } from '@tanstack/react-router'
import type { ReactNode } from 'react'

import type { Interest, StatsResponse } from '../api/generated'
import { Header } from '../Header'
import { interestLabels, verdictLabels } from '../recipes/labels'
import { INTEREST_COLORS, VERDICT_COLORS } from './colors'
import { CookedRing } from './CookedRing'
import { Donut, type Part } from './Donut'
import { count } from './format'
import { Glance } from './Glance'
import type { StatsParams } from './params'
import { SavingOverTime } from './SavingOverTime'
import { ShortsVsLong } from './ShortsVsLong'
import styles from './Stats.module.css'
import { TopChannels } from './TopChannels'
import { TopVideos } from './TopVideos'
import { useStats } from './useStats'

const route = getRouteApi('/stats')

/** What my saved playlist and ratings add up to. */
export function Stats() {
  const params = route.useSearch()
  const navigate = route.useNavigate()
  const stats = useStats(params)
  const change = (changes: Partial<StatsParams>) =>
    navigate({ search: (previous) => ({ ...previous, ...changes }) })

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
              <Card title="Cooked so far">
                <CookedRing
                  cooked={stats.data.cooked}
                  counted={stats.data.counted}
                  params={params}
                  onChange={change}
                />
              </Card>
              <Card title="Top channels">
                <TopChannels channels={stats.data.channels} />
              </Card>
              <Card title="Videos with the most to cook">
                <TopVideos videos={stats.data.top_videos} />
              </Card>
              <Card title="Verdicts">
                <p className={styles.takeaway}>{verdictTakeaway(stats.data)}</p>
                <Donut parts={verdictParts(stats.data)} noun="cooked" />
              </Card>
              <Card title="Interest">
                <p className={styles.takeaway}>
                  {interestTakeaway(stats.data)}
                </p>
                <Donut parts={interestParts(stats.data)} noun="recipes" />
              </Card>
              <Card title="Shorts vs long videos">
                <ShortsVsLong kinds={stats.data.kinds} />
              </Card>
              <Card title="Saving over time" full>
                <SavingOverTime months={stats.data.saved_by_month} />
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
  full = false,
  children,
}: {
  title: string
  full?: boolean // the whole row
  children: ReactNode
}) {
  return (
    <section className={full ? `${styles.card} ${styles.full}` : styles.card}>
      <h2 className={styles.title}>{title}</h2>
      {children}
    </section>
  )
}

function interestTakeaway(stats: StatsResponse): string {
  const marked = (interest: Interest) =>
    stats.interests.find((level) => level.interest === interest)?.count ?? 0
  const want = marked('want_to_cook')
  const curious = marked('curious')
  if (want + curious === 0) return 'No recipe is marked to cook yet.'
  return `I’ve marked ${count(want, 'recipe')} as want to cook, and ${curious} as curious.`
}

function verdictTakeaway(stats: StatsResponse): string {
  if (stats.cooked === 0)
    return 'Once I’ve cooked a recipe, how it went shows here.'
  const notAgain =
    stats.verdicts.find((level) => level.verdict === 'not_again')?.count ?? 0
  return `I’d make ${stats.cooked - notAgain} of the ${count(stats.cooked, 'recipe')} I’ve cooked again.`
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
      label: 'Cooked, never marked',
      count: stats.recipes - rated - stats.unrated,
      color: 'var(--chart-cooked-only)',
    },
  ]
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
