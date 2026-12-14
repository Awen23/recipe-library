import type { KindStatsResponse, VideoKind } from '../api/generated'
import { BarList } from './BarList'
import { percent } from './format'
import styles from './Stats.module.css'

const NAMES: Record<VideoKind, string> = {
  short: 'Shorts',
  long: 'Long videos',
}

/** How much of what I mean to cook I've cooked, from Shorts and long videos. */
export function ShortsVsLong({ kinds }: { kinds: KindStatsResponse[] }) {
  const line = takeaway(kinds)
  return (
    <>
      {line && <p className={styles.takeaway}>{line}</p>}
      <BarList
        color="var(--chart-cooked)"
        items={kinds.map(({ kind, counted, cooked }) => ({
          key: kind,
          label: NAMES[kind],
          value:
            counted === 0 ? (
              '–'
            ) : (
              <>
                {percent(cooked, counted)}
                <span className="visually-hidden"> cooked</span>
              </>
            ),
          share: counted === 0 ? 0 : cooked / counted,
          detail:
            counted === 0
              ? 'None I mean to cook'
              : `${cooked} of the ${counted} I mean to cook`,
        }))}
      />
      <p className={styles.note}>
        Counted as in “Cooked so far”. A Short is 3 minutes or less.
      </p>
    </>
  )
}

/** Which kind's recipes I'm likelier to cook: a share, not a count, so a
 * kind with fewer recipes can still win. */
function takeaway(kinds: KindStatsResponse[]): string | null {
  const shares = kinds
    .filter(({ counted }) => counted > 0)
    .map(({ kind, counted, cooked }) => ({ kind, share: cooked / counted }))
    .sort((a, b) => b.share - a.share)
  if (shares.length < 2 || shares[0].share === 0) return null
  const [more, less] = shares
  const name = (kind: VideoKind) =>
    kind === 'short' ? 'Shorts' : 'long videos'
  if (less.share === 0)
    return `So far I’ve only cooked from ${name(more.kind)}.`
  const times = Number((more.share / less.share).toFixed(1))
  if (times < 1.1)
    return 'Recipes from Shorts and long videos are about as likely to get cooked.'
  return `Recipes from ${name(more.kind)} are ${times}× as likely to get cooked as ones from ${name(less.kind)}.`
}
