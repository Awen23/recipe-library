import { http, HttpResponse } from 'msw'

import type {
  PlannedRecipeResponse,
  ShoppingListResponse,
  Tick,
} from '../api/generated'
import { server, shopping } from './server'

/** A fake API that keeps the shopping list, starting with `list`, and answers
 * each change with it as the real one does. "Done shopping" answers with
 * `plan`. Returns the changes it was sent. */
export function fakeShopping(
  list: ShoppingListResponse = shopping,
  plan: PlannedRecipeResponse[] = [],
) {
  let stored = structuredClone(list)
  const sent: string[] = []
  const answer = () => HttpResponse.json(stored)
  const withItem = (
    id: number,
    change: (item: ShoppingListResponse['items'][number]) => object,
  ) => {
    stored = {
      ...stored,
      items: stored.items.map((item) =>
        item.ingredient_id === id ? { ...item, ...change(item) } : item,
      ),
    }
  }
  server.use(
    http.get('/api/shopping', answer),
    http.put('/api/shopping/ticks/:id', async ({ params, request }) => {
      const { state } = (await request.json()) as { state: Tick }
      sent.push(`${state} ${params.id}`)
      withItem(Number(params.id), () => ({ tick: state }))
      return answer()
    }),
    http.delete('/api/shopping/ticks/:id', ({ params }) => {
      sent.push(`untick ${params.id}`)
      withItem(Number(params.id), () => ({ tick: null }))
      return answer()
    }),
    http.put('/api/ingredients/:id/merge', async ({ params, request }) => {
      const { name } = (await request.json()) as { name: string }
      sent.push(`rename ${params.id} ${name}`)
      withItem(Number(params.id), (item) => ({
        name,
        merged: [...item.merged, item.name],
      }))
      return answer()
    }),
    http.delete('/api/ingredients/:id/merge', ({ params }) => {
      sent.push(`unmerge ${params.id}`)
      // Shown under its first name again (the others aren't kept here).
      withItem(Number(params.id), (item) => ({
        name: item.merged[0] ?? item.name,
        merged: [],
      }))
      return answer()
    }),
    http.post('/api/shopping/done', () => {
      sent.push('done')
      stored = { items: [], recipes: [], without_ingredients: [] }
      return HttpResponse.json(plan)
    }),
  )
  return sent
}
