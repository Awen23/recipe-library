import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

import type {
  PlannedRecipeResponse,
  RecipeDetailsResponse,
  RecipeSummaryResponse,
  ShoppingListResponse,
  StatsResponse,
} from '../api/generated'
import planJson from './plan.json'
import detailsJson from './recipe-details.json'
import recipesJson from './recipes.json'
import shoppingJson from './shopping.json'
import statsJson from './stats.json'

/** What `GET /api/recipes` sends for the API tests' fixtures: 14 real recipes.
 * `api/tests/test_api.py` checks both files are up to date, and says how to
 * rewrite them. */
export const recipes = recipesJson as RecipeSummaryResponse[]

/** What `GET /api/recipes/{id}` sends for each of them. */
export const details = detailsJson as RecipeDetailsResponse[]

/** What `GET /api/stats` sends for them, with a few rated. */
export const stats = statsJson as StatsResponse

/** What `GET /api/plan` sends with three of them planned: oats rated before
 * planning (so still to cook), enchiladas rated since (so cooked), and bars. */
export const plan = planJson as PlannedRecipeResponse[]

/** What `GET /api/shopping` sends with the stew and lasagne planned (both use
 * garlic, and the stew has optional sriracha), the seitan sausage (no
 * ingredients read), garlic and chickpeas ticked, bin bags added, and milk left
 * from last time. */
export const shopping = shoppingJson as ShoppingListResponse

/** A shopping list with nothing on it. */
export const emptyList: ShoppingListResponse = {
  items: [],
  own_items: [],
  recipes: [],
  without_ingredients: [],
}

/** The fixture recipe called `name`, with its details. */
export function recipeNamed(name: string): RecipeDetailsResponse {
  const found = details.find((recipe) => recipe.name === name)
  if (!found) throw new Error(`No fixture recipe is called ${name}`)
  return found
}

/** A fake API. By default it answers every list with all the recipes, and has
 * nothing planned. */
export const server = setupServer(
  http.get('/api/recipes', () => HttpResponse.json(recipes)),
  http.get('/api/plan', () => HttpResponse.json([])),
  http.get('/api/shopping', () => HttpResponse.json(emptyList)),
  http.get('/api/stats', () => HttpResponse.json(stats)),
  http.get('/api/recipes/:id', ({ params }) => {
    const recipe = details.find((r) => r.id === Number(params.id))
    return recipe
      ? HttpResponse.json(recipe)
      : HttpResponse.json(
          { detail: `No recipe has the ID ${params.id}.` },
          { status: 404 },
        )
  }),
)

/** Record the query of each list the API is asked for. */
export function recordQueries(): string[] {
  const queries: string[] = []
  server.use(
    http.get('/api/recipes', ({ request }) => {
      queries.push(new URL(request.url).search)
      return HttpResponse.json(recipes)
    }),
  )
  return queries
}
