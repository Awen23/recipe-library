import { delay, http, HttpResponse } from 'msw'

import type { RecipeSummaryResponse } from '../api/generated'
import { details, recipes, server } from './server'

type Stored = RecipeSummaryResponse & { notes?: string | null }

/** Told of each rating saved, as `{ id, ...body }`, so `fakePlan` can cook it. */
export const ratingSaved = new EventTarget()

/** A fake API that keeps the ratings and notes it's sent and lists them,
 * hiding "not for me" like the real one. It starts with the `rated` ones. Each
 * save waits `saveMs`, and fails if `fail` is set. */
export function fakeRatings({
  saveMs = 0,
  fail = false,
  rated = [],
}: {
  saveMs?: number
  fail?: boolean
  rated?: (Partial<Stored> & Pick<Stored, 'id'>)[]
} = {}) {
  let stored: Stored[] = recipes.map((recipe) => ({
    ...recipe,
    ...rated.find((r) => r.id === recipe.id),
  }))
  const sent: unknown[] = []
  server.use(
    http.get('/api/recipes', () =>
      HttpResponse.json(stored.filter((r) => r.interest !== 'not_for_me')),
    ),
    http.get('/api/recipes/:id', ({ params }) => {
      const id = Number(params.id)
      const rated = stored.find((r) => r.id === id)!
      const { interest, verdict, starred, notes = null } = rated
      return HttpResponse.json({
        ...details.find((r) => r.id === id),
        interest,
        verdict,
        starred,
        notes,
      })
    }),
    http.put('/api/recipes/:id/:rating', async ({ params, request }) => {
      const id = Number(params.id)
      const body = (await request.json()) as Record<string, string | null>
      sent.push({ id, ...body })
      await delay(saveMs)
      if (fail) {
        return HttpResponse.json(
          { detail: `No recipe has the ID ${id}.` },
          { status: 404 },
        )
      }
      stored = stored.map((r) => (r.id === id ? { ...r, ...body } : r))
      ratingSaved.dispatchEvent(
        new CustomEvent('saved', { detail: { id, ...body } }),
      )
      return HttpResponse.json({
        interest: null,
        verdict: null,
        notes: null,
        starred: false,
        ...body,
        updated_at: '',
      })
    }),
  )
  return sent
}
