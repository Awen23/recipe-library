import {
  Interest,
  type ListRecipesParams,
  Sort,
  Verdict,
} from '../api/generated'

/** What the library's URL holds, under the API's names: `/?search=leek&
 * interest=curious` asks `GET /api/recipes?search=leek&interest=curious`. */
export interface LibraryParams {
  search: string
  interest: Interest[]
  verdict: Verdict[]
  cooked?: boolean
  has_ingredients?: boolean
  rated?: boolean
  starred?: boolean
  sort: Sort
  descending: boolean
}

/** What an empty URL means. These values are left out of the URL. */
export const DEFAULTS = {
  search: '',
  interest: [],
  verdict: [],
  sort: 'added',
  descending: false,
} satisfies Partial<LibraryParams>

/** The filter panel's filters, all off. */
export const NO_FILTERS = {
  interest: [],
  verdict: [],
  cooked: undefined,
  starred: undefined,
  has_ingredients: undefined,
} satisfies Partial<LibraryParams>

/** Only recipes not rated yet, which have no interest or verdict to filter by. */
export const UNRATED = {
  rated: false,
  interest: [],
  verdict: [],
  cooked: undefined,
} satisfies Partial<LibraryParams>

/** Read the URL's query, keeping only what the library understands. The router
 * also re-reads values it has already read, so `true` is as good as "true". */
export function parseLibraryParams(
  raw: Record<string, unknown>,
): LibraryParams {
  const params: LibraryParams = {
    search:
      typeof raw.search === 'string' ? raw.search.trim() : DEFAULTS.search,
    interest: list(raw.interest, Object.values(Interest)),
    verdict: list(raw.verdict, Object.values(Verdict)),
    cooked: flag(raw.cooked),
    has_ingredients: flag(raw.has_ingredients),
    rated: flag(raw.rated),
    starred: flag(raw.starred),
    sort: oneOf(Object.values(Sort), raw.sort) ?? DEFAULTS.sort,
    descending: flag(raw.descending) ?? DEFAULTS.descending,
  }
  return params.rated === false ? { ...params, ...UNRATED } : params
}

/** Whether any of the filter panel's filters is on. */
export function isFiltered(params: LibraryParams): boolean {
  return (
    params.interest.length > 0 ||
    params.verdict.length > 0 ||
    params.cooked !== undefined ||
    params.starred !== undefined ||
    params.has_ingredients !== undefined
  )
}

/** The API's query for `params`. Named one by one, because the router keeps keys
 * it doesn't know, and the API refuses them. */
export function toApiParams(params: LibraryParams): ListRecipesParams {
  return {
    search: params.search || undefined,
    interest: params.interest,
    verdict: params.verdict,
    cooked: params.cooked,
    has_ingredients: params.has_ingredients,
    rated: params.rated,
    starred: params.starred,
    sort: params.sort,
    descending: params.descending || undefined,
  }
}

/** `value` if it's one of `allowed`. */
export function oneOf<Value extends string>(
  allowed: Value[],
  value: unknown,
): Value | undefined {
  return allowed.find((option) => option === value)
}

/** `value` as a boolean, if it's one, or a URL's "true" or "false". */
export function flag(value: unknown): boolean | undefined {
  if (value === true || value === 'true') return true
  if (value === false || value === 'false') return false
  return undefined
}

// In the order the API lists them, whatever order the URL has.
function list<Value extends string>(value: unknown, allowed: Value[]): Value[] {
  const values = Array.isArray(value) ? value : [value]
  return allowed.filter((option) => values.includes(option))
}
