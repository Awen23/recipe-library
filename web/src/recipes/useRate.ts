import {
  type QueryClient,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'

import {
  getRecipe,
  type Interest,
  type PlannedRecipeResponse,
  setCooked,
  setInterest,
  setStarred,
  setVerdict,
  type Verdict,
} from '../api/generated'
import { recipeKeys } from './recipeKeys'
import { showChange } from './showChange'

/** One rating to set, or to clear with null, or a star to put on or take off. */
export type RatingChange =
  | { interest: Interest | null }
  | { verdict: Verdict | null }
  | { starred: boolean }

/** Rate recipe `id`. It shows at once; lists keep the card where it is, even
 * if it no longer belongs, so nothing jumps, and are fetched again when next
 * shown. A verdict marks it cooked on the plan, as the API does. */
export function useRate(id: number) {
  const queryClient = useQueryClient()
  const mutationKey = ['rate', id]
  const show = (change: RatingChange) => showChange(queryClient, id, change)
  const cookIfPlanned = (change: RatingChange) => {
    if (!('verdict' in change) || !change.verdict) return
    const cookedAt = new Date().toISOString()
    queryClient.setQueryData<PlannedRecipeResponse[]>(
      recipeKeys.plan(),
      (plan) =>
        plan?.map((r) =>
          r.id === id && !r.cooked_at ? { ...r, cooked_at: cookedAt } : r,
        ),
    )
  }
  // Whether this is the recipe's only rating still saving: a newer one shows
  // what the user chose last, so it mustn't be overwritten.
  const isLatest = () => queryClient.isMutating({ mutationKey }) === 1

  return useMutation({
    mutationKey,
    // One recipe's ratings are saved in the order they were made.
    scope: { id: `rate-${id}` },
    mutationFn: (change: RatingChange) =>
      'interest' in change
        ? setInterest(id, change)
        : 'verdict' in change
          ? setVerdict(id, change)
          : setStarred(id, change),
    onMutate: (change) => {
      show(change)
      cookIfPlanned(change)
    },
    // Again, for lists that arrived while it was saving.
    // Cooking is shown whatever else is saving: a plan answer may have hidden it.
    onSuccess: (_saved, change) => {
      cookIfPlanned(change)
      if (isLatest()) show(change)
    },
    // What's saved is unknown, so it's fetched, and shown in place.
    onError: async () => {
      if (!isLatest()) return
      void queryClient.invalidateQueries({ queryKey: recipeKeys.plan() })
      const saved = await queryClient.fetchQuery({
        queryKey: recipeKeys.detail(id),
        queryFn: () => getRecipe(id),
        staleTime: 0,
      })
      show({ interest: saved.interest })
      show({ verdict: saved.verdict })
      show({ starred: saved.starred })
    },
    onSettled: (_saved, _error, change) =>
      markOutOfDate(queryClient, 'verdict' in change),
  })
}

/** Say a planned recipe wasn't cooked after all, which puts back the verdict it
 * had before. Only the API knows that one, so this shows once it's saved. */
export function useUncook(id: number) {
  const queryClient = useQueryClient()
  const mutationKey = ['rate', id]
  return useMutation({
    mutationKey,
    // After any verdict still saving, which would mark it cooked again.
    scope: { id: `rate-${id}` },
    mutationFn: () => setCooked(id, { cooked: false }),
    onSuccess: (plan) => {
      const saved = plan.find((r) => r.id === id)
      if (!saved || queryClient.isMutating({ mutationKey }) > 1) return
      showChange(queryClient, id, { verdict: saved.verdict })
      queryClient.setQueryData<PlannedRecipeResponse[]>(
        recipeKeys.plan(),
        (shown) =>
          shown?.map((r) => (r.id === id ? { ...r, cooked_at: null } : r)),
      )
    },
    onSettled: () => markOutOfDate(queryClient, true),
  })
}

/** Have lists fetched again when next shown. Not the plan: it's kept up to date
 * here, and fetching it again could undo a plan change still saving. */
async function markOutOfDate(queryClient: QueryClient, cooking: boolean) {
  await queryClient.invalidateQueries({
    queryKey: recipeKeys.all,
    predicate: ({ queryKey }) => queryKey[1] !== 'plan',
    refetchType: 'none',
  })
  // A cooked recipe leaves the shopping list, which may be open behind it.
  if (cooking)
    void queryClient.invalidateQueries({ queryKey: recipeKeys.shopping() })
}
