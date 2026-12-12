import {
  Interest,
  type ListRecipesParams,
  Sort,
  Verdict,
} from '../api/generated'

/** What the library's URL holds, under the API's names: `/?search=leek&
 * interest=curious` asks `GET /api/recipes?search=leek&interest=curious`. */
export interface LibrarySearch {
  search: string
  interest: Interest[]
  verdict: Verdict[]
  cooked?: boolean
  rated?: boolean
  has_ingredients?: boolean
  sort: Sort
  descending: boolean
}

/** What an empty URL means. These values are left out of the URL. */
export const DEFAULTS = {
  search: '',
  interest: [],
  verdict: [],
  sort: 'name',
  descending: false,
} satisfies Partial<LibrarySearch>

/** The filters, all off. The search and sort aren't filters. */
export const NO_FILTERS = {
  interest: [],
  verdict: [],
  cooked: undefined,
  rated: undefined,
  has_ingredients: undefined,
} satisfies Partial<LibrarySearch>

/** Read the URL's query, keeping only what the library understands. The router
 * also re-reads values it has already read, so `true` is as good as "true". */
export function parseLibrarySearch(
  raw: Record<string, unknown>,
): LibrarySearch {
  return {
    search:
      typeof raw.search === 'string' ? raw.search.trim() : DEFAULTS.search,
    interest: list(raw.interest, Object.values(Interest)),
    verdict: list(raw.verdict, Object.values(Verdict)),
    cooked: flag(raw.cooked),
    rated: flag(raw.rated),
    has_ingredients: flag(raw.has_ingredients),
    sort:
      Object.values(Sort).find((sort) => sort === raw.sort) ?? DEFAULTS.sort,
    descending: flag(raw.descending) ?? DEFAULTS.descending,
  }
}

/** Whether any filter is on. */
export function isFiltered(search: LibrarySearch): boolean {
  return (
    search.interest.length > 0 ||
    search.verdict.length > 0 ||
    search.cooked !== undefined ||
    search.rated !== undefined ||
    search.has_ingredients !== undefined
  )
}

/** The API's query for `search`. Named one by one, because the router keeps keys
 * it doesn't know, and the API refuses them. */
export function toApiParams(search: LibrarySearch): ListRecipesParams {
  return {
    search: search.search || undefined,
    interest: search.interest,
    verdict: search.verdict,
    cooked: search.cooked,
    rated: search.rated,
    has_ingredients: search.has_ingredients,
    sort: search.sort,
    descending: search.descending || undefined,
  }
}

function flag(value: unknown): boolean | undefined {
  if (value === true || value === 'true') return true
  if (value === false || value === 'false') return false
  return undefined
}

// In the order the API lists them, whatever order the URL has.
function list<Value extends string>(value: unknown, allowed: Value[]): Value[] {
  const values = Array.isArray(value) ? value : [value]
  return allowed.filter((level) => values.includes(level))
}
