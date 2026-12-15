import { http, HttpResponse } from 'msw'

import type { PlannedRecipeResponse } from '../api/generated'
import { plan, recipes, server } from './server'

/** A fake API that keeps the plan, starting with `planned`, and answers each
 * change with it as the real one does. A verdict marks a planned recipe cooked,
 * then goes on to `fakeRatings`, if it's set up first. Returns the changes it
 * was sent. */
export function fakePlan(planned: PlannedRecipeResponse[] = plan) {
  let stored = [...planned]
  const sent: string[] = []
  const answer = () => HttpResponse.json(stored)
  server.use(
    http.get('/api/plan', answer),
    http.put('/api/plan/recipes/:id', ({ params }) => {
      const id = Number(params.id)
      sent.push(`add ${id}`)
      const recipe = recipes.find((r) => r.id === id)!
      if (!stored.some((r) => r.id === id)) {
        stored.push({
          ...recipe,
          added_at: '2026-12-13T10:00:00',
          cooked_at: null,
        })
      }
      return answer()
    }),
    http.delete('/api/plan/recipes/:id', ({ params }) => {
      sent.push(`remove ${params.id}`)
      stored = stored.filter((r) => r.id !== Number(params.id))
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
            },
      )
      return answer()
    }),
    http.put('/api/recipes/:id/verdict', async ({ params, request }) => {
      const { verdict } = (await request.clone().json()) as {
        verdict: PlannedRecipeResponse['verdict']
      }
      const cookedAt = verdict ? '2026-12-13T19:00:00' : null
      stored = stored.map((r) =>
        r.id !== Number(params.id)
          ? r
          : { ...r, verdict, cooked_at: r.cooked_at ?? cookedAt },
      )
    }),
    http.delete('/api/plan/cooked', () => {
      sent.push('clear cooked')
      stored = stored.filter((r) => !r.cooked_at)
      return answer()
    }),
  )
  return sent
}
