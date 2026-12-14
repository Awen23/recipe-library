import { useState } from 'react'

import type { ChannelStatsResponse } from '../api/generated'
import type { Option } from '../library/options'
import { BarList } from './BarList'
import { count, percent, plural } from './format'
import { Segmented } from './Segmented'
import styles from './Stats.module.css'

type View = 'saved' | 'cooked' | 'untried'

const VIEWS: Option<View>[] = [
  { value: 'saved', label: 'Most saved' },
  { value: 'cooked', label: 'Most cooked' },
  { value: 'untried', label: 'Untried' },
]

/** What each view ranks by, and which channels it ranks. */
const RANKS: Record<
  View,
  {
    measure: 'videos' | 'cooked'
    nouns: [string, string]
    color: string
    keep: (channel: ChannelStatsResponse) => boolean
  }
> = {
  saved: {
    measure: 'videos',
    nouns: ['video', 'videos'],
    color: 'var(--chart-bar)',
    keep: (channel) => channel.videos > 0,
  },
  cooked: {
    measure: 'cooked',
    nouns: ['recipe cooked', 'recipes cooked'],
    color: 'var(--chart-cooked)',
    keep: (channel) => channel.cooked > 0,
  },
  untried: {
    measure: 'videos',
    nouns: ['video', 'videos'],
    color: 'var(--chart-bar-quiet)',
    keep: (channel) => channel.videos > 0 && channel.cooked === 0,
  },
}
const TOP = 10

/** The channels I save from and cook from most, and the ones I save from but
 * haven't cooked from. A view of the counts, so it isn't kept in the URL. */
export function TopChannels({
  channels,
}: {
  channels: ChannelStatsResponse[]
}) {
  const [view, setView] = useState<View>('saved')
  if (channels.length === 0)
    return <p className={styles.takeaway}>No channels yet.</p>

  const { measure, nouns, color, keep } = RANKS[view]
  // Sorting keeps the API's order, by name, for ties.
  const ranked = channels.filter(keep).sort((a, b) => b[measure] - a[measure])
  const top = ranked.slice(0, TOP)
  const most = top[0]?.[measure] ?? 0

  return (
    <>
      <p className={styles.takeaway}>{takeaway(channels, ranked, view)}</p>
      <div className={styles.controls}>
        <Segmented
          legend="Rank channels by"
          options={VIEWS}
          chosen={view}
          onChange={setView}
        />
      </div>
      <BarList
        ordered
        color={color}
        items={top.map((channel, index) => ({
          key: String(index),
          label: channel.channel,
          value: (
            <>
              {channel[measure]}
              <span className="visually-hidden">
                {' '}
                {plural(channel[measure], ...nouns)}
              </span>
            </>
          ),
          share: channel[measure] / most,
        }))}
      />
    </>
  )
}

function takeaway(
  channels: ChannelStatsResponse[],
  ranked: ChannelStatsResponse[],
  view: View,
): string {
  const saved = count(channels.length, 'channel')
  switch (view) {
    case 'cooked':
      return ranked.length === 0
        ? `I haven’t cooked from any of the ${saved} I’ve saved from yet.`
        : `I’ve cooked from ${ranked.length} of the ${saved} I’ve saved from.`
    case 'untried': {
      if (ranked.length === 0)
        return 'I’ve cooked from every channel I’ve saved from.'
      if (ranked.length === channels.length)
        return `I haven’t cooked from any of the ${saved} I’ve saved from yet.`
      const [first] = ranked
      return `I’ve never cooked from ${ranked.length} of the ${saved} I’ve saved from, most of all ${first.channel}, with ${count(first.videos, 'video')}.`
    }
    case 'saved': {
      if (ranked.length <= TOP) return `I’ve saved from ${saved}.`
      const total = channels.reduce((sum, channel) => sum + channel.videos, 0)
      const fromTop = ranked
        .slice(0, TOP)
        .reduce((sum, channel) => sum + channel.videos, 0)
      return `The top ${TOP} of ${saved} account for ${percent(fromTop, total)} of the videos I’ve saved.`
    }
  }
}
