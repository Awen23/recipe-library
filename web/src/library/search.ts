/** What the library's URL holds: `/?search=leek`. Names match the API's. */
export interface LibrarySearch {
  search?: string
}

/** Read the URL's query, keeping only what the library understands. Every key is
 * returned, even when unset, so a bad value in the URL can't slip through. */
export function parseLibrarySearch(
  raw: Record<string, unknown>,
): LibrarySearch {
  return { search: text(raw.search) }
}

// The router reads `?search=123` as a number, so numbers are taken as text too.
function text(value: unknown): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined
  return String(value).trim() || undefined
}
