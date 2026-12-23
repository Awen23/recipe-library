import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  addOwnItem,
  doneShopping,
  getShopping,
  mergeIngredient,
  removeOwnItem,
  removeTick,
  setTick,
  type ShoppingListResponse,
  tickOwnItem,
  undoDoneShopping,
  unmergeIngredients,
} from '../api/generated'
import type { Plan } from '../plan/usePlan'
import { recipeKeys } from '../recipes/recipeKeys'

export type ShoppingList = ShoppingListResponse

/** The shopping list, worked out from the plan each time it's asked for. */
export function useShopping() {
  return useQuery({
    queryKey: recipeKeys.shopping(),
    queryFn: ({ signal }) => getShopping({ signal }),
  })
}

/** A change to the list: `own` ones are to what I added myself. */
export type ShoppingChange =
  | { tick: number; ticked: boolean }
  | { tickOwn: number; ticked: boolean }
  | { add: string }
  | { removeOwn: number }
  | { rename: number; name: string }
  | { unmerge: number }

function send(change: ShoppingChange) {
  if ('tick' in change)
    return change.ticked ? setTick(change.tick) : removeTick(change.tick)
  if ('tickOwn' in change)
    return tickOwnItem(change.tickOwn, { ticked: change.ticked })
  if ('add' in change) return addOwnItem({ name: change.add })
  if ('removeOwn' in change) return removeOwnItem(change.removeOwn)
  if ('rename' in change)
    return mergeIngredient(change.rename, { name: change.name })
  return unmergeIngredients(change.unmerge)
}

/** The list with a tick changed, which shows before it's saved. */
function changed(list: ShoppingList, change: ShoppingChange): ShoppingList {
  if ('tick' in change)
    return {
      ...list,
      items: list.items.map((item) =>
        item.ingredient_id === change.tick
          ? { ...item, ticked: change.ticked }
          : item,
      ),
    }
  if ('tickOwn' in change)
    return {
      ...list,
      own_items: list.own_items.map((item) =>
        item.id === change.tickOwn ? { ...item, ticked: change.ticked } : item,
      ),
    }
  return list
}

/** Change the list. A tick shows at once; the API answers with the list. */
export function useChangeShopping() {
  const queryClient = useQueryClient()
  const queryKey = recipeKeys.shopping()
  const mutationKey = ['shopping']
  const isLatest = () => queryClient.isMutating({ mutationKey }) === 1

  return useMutation({
    mutationKey,
    scope: { id: 'shopping' },
    mutationFn: send,
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData<ShoppingList>(
        queryKey,
        (list) => list && changed(list, change),
      )
    },
    onSuccess: (list) => {
      if (isLatest()) queryClient.setQueryData(queryKey, list)
    },
    onError: () => {
      if (isLatest()) void queryClient.invalidateQueries({ queryKey })
    },
  })
}

/** What finishing a shop and undoing it share: the API answers with the plan,
 * whose recipes it marks shopped for. */
function useShowPlan() {
  const queryClient = useQueryClient()
  return async (plan: Plan) => {
    queryClient.setQueryData(recipeKeys.plan(), plan)
    // Waited for, so what's said about it and the new list show together.
    await queryClient.invalidateQueries({ queryKey: recipeKeys.shopping() })
  }
}

/** Finish the shop, keeping what isn't ticked for next time or not. */
export function useDoneShopping() {
  const showPlan = useShowPlan()
  return useMutation({
    mutationKey: ['shopping'],
    // After any tick still saving, whose answer would bring the list back.
    scope: { id: 'shopping' },
    mutationFn: (body: { keep: boolean }) => doneShopping(body),
    onSuccess: ({ plan }) => showPlan(plan),
  })
}

/** Undo the "Done shopping" made at a time the API gave. */
export function useUndoShopping() {
  const showPlan = useShowPlan()
  return useMutation({
    mutationKey: ['shopping'],
    scope: { id: 'shopping' },
    mutationFn: (doneAt: string) => undoDoneShopping(doneAt),
    onSuccess: showPlan,
  })
}
