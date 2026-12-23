import type { PlannedRecipeResponse } from '../api/generated'

/** Which part of the page a recipe is in. */
export type Section = 'shopped' | 'to-shop-for' | 'cooked'

/** A recipe where it was first shown, so nothing moves as I cook it or take it
 * off, until I come back to the page. */
export interface Placed {
  recipe: PlannedRecipeResponse
  section: Section
  /** Taken off the plan, which can be undone in its place. */
  takenOff: boolean
}

function sectionOf(recipe: PlannedRecipeResponse): Section {
  if (recipe.cooked_at) return 'cooked'
  return recipe.shopped_at ? 'shopped' : 'to-shop-for'
}

/** Where each recipe goes now `plan` has changed, given where they `were`. */
export function place(
  were: readonly Placed[],
  plan: readonly PlannedRecipeResponse[],
): Placed[] {
  const byId = new Map(plan.map((recipe) => [recipe.id, recipe]))
  const kept = were.flatMap((placed): Placed[] => {
    const recipe = byId.get(placed.recipe.id)
    if (!recipe) {
      // Cooked ones were cleared, which is what was asked for.
      return placed.recipe.cooked_at ? [] : [{ ...placed, takenOff: true }]
    }
    // Not cooked after all, or planned again: it's no longer among the cooked.
    if (placed.section === 'cooked' && !recipe.cooked_at) return []
    // Planned again since I shopped for it, so it's to shop for again.
    if (placed.section === 'shopped' && !recipe.shopped_at) return []
    return [{ ...placed, recipe, takenOff: false }]
  })
  const shown = new Set(kept.map(({ recipe }) => recipe.id))
  const added = plan
    .filter((recipe) => !shown.has(recipe.id))
    .map((recipe) => ({
      recipe,
      section: sectionOf(recipe),
      takenOff: false,
    }))
  return [...kept, ...added]
}
