import type { Interest, Sort, Verdict } from '../api/generated'
import {
  interestLabels,
  levels,
  sortLabels,
  verdictLabels,
} from '../recipes/labels'

/** What the library's URL holds. The names are the API's, so it's sent as is:
 * `/?search=leek&interest=curious` asks `GET /api/recipes?search=leek&…`. */
export interface LibrarySearch {
  search?: string
  interest?: Interest[]
  verdict?: Verdict[]
  cooked?: boolean
  has_ingredients?: boolean
  include_not_for_me?: boolean
  sort?: Sort
  descending?: boolean
}

/** Read the URL's query, keeping only what the library understands. Every key is
 * returned, even when unset, so a bad value in the URL can't slip through. */
export function parseLibrarySearch(
  raw: Record<string, unknown>,
): LibrarySearch {
  return {
    search: text(raw.search),
    interest: list(raw.interest, levels(interestLabels)),
    verdict: list(raw.verdict, levels(verdictLabels)),
    cooked: flag(raw.cooked),
    has_ingredients: flag(raw.has_ingredients),
    include_not_for_me: flag(raw.include_not_for_me) || undefined,
    sort: oneOf<Sort>(raw.sort, levels(sortLabels)),
    descending: flag(raw.descending) || undefined,
  }
}

/** Whether anything narrows the list, besides the search. */
export function isFiltered(search: LibrarySearch): boolean {
  return Boolean(
    search.interest?.length ||
    search.verdict?.length ||
    search.cooked !== undefined ||
    search.has_ingredients !== undefined ||
    search.include_not_for_me,
  )
}

function text(value: unknown): string | undefined {
  return typeof value === 'string' ? value.trim() || undefined : undefined
}

// The router also re-checks values it has already read, so true is as good as
// "true".
function flag(value: unknown): boolean | undefined {
  if (value === true || value === 'true') return true
  if (value === false || value === 'false') return false
  return undefined
}

function oneOf<Level extends string>(
  value: unknown,
  allowed: Level[],
): Level | undefined {
  return allowed.find((level) => level === value)
}

function list<Level extends Interest | Verdict>(
  value: unknown,
  allowed: Level[],
): Level[] | undefined {
  const values = Array.isArray(value) ? value : [value]
  const kept = allowed.filter((level) => values.includes(level))
  return kept.length ? kept : undefined
}
