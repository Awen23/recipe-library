import { http, HttpResponse } from 'msw'

import type { PlannedRecipeResponse } from '../api/generated'
import { ratingSaved } from './ratings'
import { plan, recipes, server } from './server'

/** A fake API that keeps the plan, starting with `planned`, and answers each
 * change with it as the real one does. A verdict `fakeRatings` saves marks a
 * planned recipe cooked. Returns the changes it was sent. */
export function fakePlan(planned: PlannedRecipeResponse[] = plan) {
  let stored = [...planned]
  let off: PlannedRecipeResponse[] = []
  // Each one's verdict before it's cooked, to put back if it wasn't.
  const before = new Map(
    planned.map((r) => [r.id, r.cooked_at ? null : r.verdict]),
  )
  const sent: string[] = []
  const answer = () => HttpResponse.json(stored)
  server.use(
    http.get('/api/plan', answer),
    http.put('/api/plan/recipes/:id', ({ params }) => {
      const id = Number(params.id)
      sent.push(`add ${id}`)
      const recipe = recipes.find((r) => r.id === id)!
      if (!stored.some((r) => r.id === id && !r.cooked_at)) {
        stored = stored.filter((r) => r.id !== id)
        stored.push({
          ...recipe,
          added_at: '2026-12-13T10:00:00',
          cooked_at: null,
          shopped_at: null,
        })
      }
      return answer()
    }),
    http.delete('/api/plan/recipes/:id', ({ params }) => {
      sent.push(`remove ${params.id}`)
      const id = Number(params.id)
      off = [...off, ...stored.filter((r) => r.id === id)]
      stored = stored.filter((r) => r.id !== id)
      return answer()
    }),
    http.post('/api/plan/recipes/:id/restore', ({ params }) => {
      sent.push(`restore ${params.id}`)
      stored.push(off.findLast((r) => r.id === Number(params.id))!)
      stored.sort((a, b) => a.added_at.localeCompare(b.added_at))
      return answer()
    }),
    http.patch('/api/plan/recipes/:id', async ({ params, request }) => {
      const { cooked } = (await request.json()) as { cooked: boolean }
      sent.push(`${cooked ? 'cook' : 'uncook'} ${params.id}`)
      stored = stored.map((r) =>
        r.id !== Number(params.id)
          ? r
          : {
              ...r,
              cooked_at: cooked ? (r.cooked_at ?? '2026-12-13T19:00:00') : null,
              verdict: cooked ? r.verdict : (before.get(r.id) ?? null),
            },
      )
      return answer()
    }),
    http.delete('/api/plan/cooked', () => {
      sent.push('clear cooked')
      off = [...off, ...stored.filter((r) => r.cooked_at)]
      stored = stored.filter((r) => !r.cooked_at)
      return answer()
    }),
  )
  ratingSaved.addEventListener('saved', (event) => {
    const { id, ...saved } = (event as CustomEvent).detail as {
      id: number
    } & Partial<PlannedRecipeResponse>
    const cooked = saved.verdict ? '2026-12-13T19:00:00' : null
    stored = stored.map((r) =>
      r.id !== id ? r : { ...r, ...saved, cooked_at: r.cooked_at ?? cooked },
    )
  })
  return sent
}
