import { useState } from 'react'

import type { ChannelStatsResponse } from '../api/generated'
import { ChooseOne } from '../library/Choices'
import type { Option } from '../library/options'
import { BarList } from './BarList'
import { percent } from './format'
import styles from './Stats.module.css'

type Measure = 'videos' | 'cooked'

const MEASURES: Option<Measure>[] = [
  { value: 'videos', label: 'Videos saved' },
  { value: 'cooked', label: 'Recipes cooked' },
]
const NOUNS: Record<Measure, [string, string]> = {
  videos: ['video', 'videos'],
  cooked: ['recipe cooked', 'recipes cooked'],
}
const COLORS: Record<Measure, string> = {
  videos: 'var(--chart-bar)',
  cooked: 'var(--chart-cooked)',
}
const TOP = 10

/** The channels I save from and cook from most. */
export function TopChannels({
  channels,
}: {
  channels: ChannelStatsResponse[]
}) {
  const [measure, setMeasure] = useState<Measure>('videos')
  // Sorting keeps the API's order, by name, for ties.
  const top = channels
    .filter((channel) => channel[measure] > 0)
    .sort((a, b) => b[measure] - a[measure])
    .slice(0, TOP)
  const most = top[0]?.[measure] ?? 0

  return (
    <>
      <p className={styles.takeaway}>{takeaway(channels, top, measure)}</p>
      <div className={styles.controls}>
        <ChooseOne
          legend="Rank by"
          options={MEASURES}
          chosen={measure}
          onChange={setMeasure}
        />
      </div>
      <BarList
        ordered
        color={COLORS[measure]}
        items={top.map((channel, index) => ({
          key: `${index} ${channel.channel}`,
          label: channel.channel.trim(),
          value: (
            <>
              {channel[measure]}
              <span className="visually-hidden">
                {' '}
                {NOUNS[measure][channel[measure] === 1 ? 0 : 1]}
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
  top: ChannelStatsResponse[],
  measure: Measure,
): string {
  if (measure === 'cooked') {
    const cookedFrom = channels.filter((channel) => channel.cooked > 0).length
    return `I’ve cooked from ${cookedFrom} of the ${channels.length} channels I’ve saved from.`
  }
  const total = channels.reduce((sum, channel) => sum + channel.videos, 0)
  const fromTop = top.reduce((sum, channel) => sum + channel.videos, 0)
  return `The top ${top.length} of ${channels.length} channels made ${percent(fromTop, total)} of the videos I’ve saved.`
}
