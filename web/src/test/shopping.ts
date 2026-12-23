import { http, HttpResponse } from 'msw'

import type {
  PlannedRecipeResponse,
  ShoppingListResponse,
} from '../api/generated'
import { emptyList, server, shopping } from './server'

/** A fake API that keeps the shopping list, starting with `list`, and answers
 * each change with it as the real one does. "Done shopping" answers with
 * `plan`. Returns the changes it was sent. */
export function fakeShopping(
  list: ShoppingListResponse = shopping,
  plan: PlannedRecipeResponse[] = [],
) {
  let stored = structuredClone(list)
  let before = stored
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
    http.put('/api/shopping/ticks/:id', ({ params }) => {
      sent.push(`tick ${params.id}`)
      withItem(Number(params.id), () => ({ ticked: true }))
      return answer()
    }),
    http.delete('/api/shopping/ticks/:id', ({ params }) => {
      sent.push(`untick ${params.id}`)
      withItem(Number(params.id), () => ({ ticked: false }))
      return answer()
    }),
    http.post('/api/shopping/items', async ({ request }) => {
      const { name } = (await request.json()) as { name: string }
      sent.push(`add ${name}`)
      const id = 100 + stored.own_items.length
      const added = { id, name, amount: '', ticked: false, kept: false }
      stored = { ...stored, own_items: [...stored.own_items, added] }
      return answer()
    }),
    http.patch('/api/shopping/items/:id', async ({ params, request }) => {
      const { ticked } = (await request.json()) as { ticked: boolean }
      sent.push(`${ticked ? 'tick' : 'untick'} own ${params.id}`)
      stored = {
        ...stored,
        own_items: stored.own_items.map((item) =>
          item.id === Number(params.id) ? { ...item, ticked } : item,
        ),
      }
      return answer()
    }),
    http.delete('/api/shopping/items/:id', ({ params }) => {
      sent.push(`remove own ${params.id}`)
      stored = {
        ...stored,
        own_items: stored.own_items.filter((i) => i.id !== Number(params.id)),
      }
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
    http.post('/api/shopping/done', async ({ request }) => {
      const { keep } = (await request.json()) as { keep: boolean }
      sent.push(keep ? 'done, keeping' : 'done')
      before = stored
      const left = stored.items.filter((i) => !i.ticked && !i.optional)
      stored = {
        ...emptyList,
        own_items: keep
          ? left.map(({ name, amount }, id) => ({
              id,
              name,
              amount,
              ticked: false,
              kept: true,
            }))
          : [],
      }
      return HttpResponse.json({ done_at: '2026-12-13T12:00:00.5', plan })
    }),
    http.delete('/api/shopping/done/:doneAt', ({ params }) => {
      sent.push(`undo done ${params.doneAt}`)
      stored = before
      return HttpResponse.json(plan)
    }),
  )
  return sent
}
