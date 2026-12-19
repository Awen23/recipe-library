import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  doneShopping,
  getShopping,
  mergeIngredient,
  removeTick,
  setTick,
  type ShoppingListResponse,
  type Tick,
  unmergeIngredients,
} from '../api/generated'
import { recipeKeys } from '../recipes/recipeKeys'

export type ShoppingList = ShoppingListResponse

/** The shopping list, worked out from the plan each time it's asked for. */
export function useShopping() {
  return useQuery({
    queryKey: recipeKeys.shopping(),
    queryFn: ({ signal }) => getShopping({ signal }),
  })
}

/** A change to the list. */
export type ShoppingChange =
  | { tick: number; state: Tick | null }
  | { rename: number; name: string }
  | { unmerge: number }

/** Change the list. A tick shows at once; the API answers with the list. */
export function useChangeShopping() {
  const queryClient = useQueryClient()
  const queryKey = recipeKeys.shopping()
  const mutationKey = ['shopping']
  const isLatest = () => queryClient.isMutating({ mutationKey }) === 1

  return useMutation({
    mutationKey,
    scope: { id: 'shopping' },
    mutationFn: (change: ShoppingChange) =>
      'tick' in change
        ? change.state
          ? setTick(change.tick, { state: change.state })
          : removeTick(change.tick)
        : 'rename' in change
          ? mergeIngredient(change.rename, { name: change.name })
          : unmergeIngredients(change.unmerge),
    onMutate: async (change) => {
      if (!('tick' in change)) return
      await queryClient.cancelQueries({ queryKey })
      queryClient.setQueryData<ShoppingList>(
        queryKey,
        (list) =>
          list && {
            ...list,
            items: list.items.map((item) =>
              item.ingredient_id === change.tick
                ? { ...item, tick: change.state }
                : item,
            ),
          },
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

/** Mark the list's recipes shopped for. The API answers with the plan. */
export function useDoneShopping() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationKey: ['shopping'],
    // After any tick still saving, whose answer would bring the list back.
    scope: { id: 'shopping' },
    mutationFn: () => doneShopping(),
    onSuccess: (plan) => {
      queryClient.setQueryData(recipeKeys.plan(), plan)
      void queryClient.invalidateQueries({ queryKey: recipeKeys.shopping() })
    },
  })
}
