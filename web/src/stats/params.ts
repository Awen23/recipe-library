import type { GetStatsParams } from '../api/generated'

/** What the stats page's URL holds: which recipes count as ones I mean to cook,
 * besides those I've cooked or want to cook. */
export interface StatsParams {
  curious: boolean
  unrated: boolean
}

/** What an empty URL means. These values are left out of the URL. */
export const STATS_DEFAULTS: StatsParams = { curious: false, unrated: true }

/** Read the URL's query, keeping only what the page understands. */
export function parseStatsParams(raw: Record<string, unknown>): StatsParams {
  return {
    curious: flag(raw.curious) ?? STATS_DEFAULTS.curious,
    unrated: flag(raw.unrated) ?? STATS_DEFAULTS.unrated,
  }
}

/** The API's query for `params`. */
export function toApiParams(params: StatsParams): GetStatsParams {
  return {
    include_curious: params.curious,
    include_unrated: params.unrated,
  }
}

function flag(value: unknown): boolean | undefined {
  if (value === true || value === 'true') return true
  if (value === false || value === 'false') return false
  return undefined
}
