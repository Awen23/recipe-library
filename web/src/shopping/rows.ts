import type {
  RecipeUseResponse,
  ShoppingItemResponse,
  ShoppingListResponse,
} from '../api/generated'
import type { ShoppingChange } from './useShopping'

/** A row of the list: a recipe's ingredient, or something I added. */
export interface ShoppingRow {
  key: string
  name: string
  amount: string
  ticked: boolean
  group: 'to-buy' | 'optional' | 'kept'
  /** The recipes that need it: none for what I added. */
  recipes: RecipeUseResponse[]
  /** The ingredient it is, to rename: null for what I added. */
  ingredient: ShoppingItemResponse | null
  tick: ShoppingChange
  remove: ShoppingChange | null
}

/** Every row of the list, by name. */
export function rowsOf(list: ShoppingListResponse): ShoppingRow[] {
  const needed = list.items.map((item): ShoppingRow => ({
    key: `ingredient-${item.ingredient_id}`,
    name: item.name,
    amount: item.amount,
    ticked: item.ticked,
    group: item.optional ? 'optional' : 'to-buy',
    recipes: item.recipes,
    ingredient: item,
    tick: { tick: item.ingredient_id, ticked: !item.ticked },
    remove: null,
  }))
  const own = list.own_items.map((item): ShoppingRow => ({
    key: `own-${item.id}`,
    name: item.name,
    amount: item.amount,
    ticked: item.ticked,
    group: item.kept ? 'kept' : 'to-buy',
    recipes: [],
    ingredient: null,
    tick: { tickOwn: item.id, ticked: !item.ticked },
    remove: { removeOwn: item.id },
  }))
  return [...needed, ...own].sort((a, b) =>
    a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }),
  )
}

/** The name the list shows an ingredient by, then those it was read as. */
export function namesOf(item: ShoppingItemResponse): string[] {
  return [item.name, ...item.merged]
}
