/** `part` of `whole` as a whole percentage, such as "12%". Only none is 0%,
 * and only all is 100%. */
export function percent(part: number, whole: number): string {
  if (whole === 0) return '0%'
  const rounded = Math.round((part / whole) * 100)
  if (part > 0 && part < whole) return `${Math.min(Math.max(rounded, 1), 99)}%`
  return `${rounded}%`
}

/** The noun for `n` of them: "video" for 1, else "videos". */
export function plural(n: number, noun: string, nouns = `${noun}s`): string {
  return n === 1 ? noun : nouns
}

/** `n` and its noun, such as "1 video" or "12 videos". */
export function count(n: number, noun: string, nouns?: string): string {
  return `${n} ${plural(n, noun, nouns)}`
}

const AGO = new Intl.RelativeTimeFormat('en-GB', { numeric: 'auto' })
const DAY = 24 * 60 * 60 * 1000

/** How long ago `addedAt`, a UTC time, was: "yesterday" or "20 months ago". */
export function savedAgo(addedAt: string, now: number): string {
  const days = Math.floor((now - Date.parse(`${addedAt}Z`)) / DAY)
  if (days < 30) return AGO.format(-days, 'day')
  if (days < 730) return AGO.format(-Math.floor(days / 30.44), 'month')
  return AGO.format(-Math.floor(days / 365.25), 'year')
}
