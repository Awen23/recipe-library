import { flag } from '../library/params'

/** What the Plan page's URL holds, so opening a recipe from it and closing it
 * comes back to the same place: whether "Add recipes" is open, and its search. */
export interface PlanParams {
  add?: boolean
  find?: string
}

/** Read the URL's query, keeping only what the page understands. */
export function parsePlanParams(raw: {
  add?: unknown
  find?: unknown
}): PlanParams {
  const find = typeof raw.find === 'string' ? raw.find.trim() : ''
  return { add: flag(raw.add), find: find || undefined }
}
