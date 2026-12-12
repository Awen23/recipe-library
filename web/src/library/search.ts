/** What the library's URL holds: `/?q=leek`. */
export interface LibrarySearch {
  q?: string
}

/** Read the URL's query, keeping only what the library understands. */
export function parseLibrarySearch(
  search: Record<string, unknown>,
): LibrarySearch {
  const q = typeof search.q === 'string' ? search.q.trim() : ''
  return q ? { q } : {}
}
