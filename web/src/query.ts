/** URL queries the way the API reads them: a list repeats its key
 * (`?interest=curious&interest=want_to_cook`), and every value is text, so
 * `?search=123` stays a search. The router's default writes JSON instead. */

export function parseQuery(query: string): Record<string, string | string[]> {
  const parsed: Record<string, string | string[]> = {}
  for (const [key, value] of new URLSearchParams(query)) {
    const earlier = parsed[key]
    parsed[key] =
      earlier === undefined
        ? value
        : [...(Array.isArray(earlier) ? earlier : [earlier]), value]
  }
  return parsed
}

export function stringifyQuery(values: Record<string, unknown>): string {
  const query = new URLSearchParams()
  for (const [key, value] of Object.entries(values)) {
    for (const item of Array.isArray(value) ? value : [value]) {
      if (item !== undefined) query.append(key, String(item))
    }
  }
  const text = query.toString()
  return text ? `?${text}` : ''
}
