import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

import type {
  RecipeDetailsResponse,
  RecipeSummaryResponse,
  StatsResponse,
} from '../api/generated'
import detailsJson from './recipe-details.json'
import recipesJson from './recipes.json'
import statsJson from './stats.json'

/** What `GET /api/recipes` sends for the API tests' fixtures: 14 real recipes.
 * `api/tests/test_api.py` checks both files are up to date, and says how to
 * rewrite them. */
export const recipes = recipesJson as RecipeSummaryResponse[]

/** What `GET /api/recipes/{id}` sends for each of them. */
export const details = detailsJson as RecipeDetailsResponse[]

/** What `GET /api/stats` sends for them, with a few rated. */
export const stats = statsJson as StatsResponse

/** The fixture recipe called `name`, with its details. */
export function recipeNamed(name: string): RecipeDetailsResponse {
  const found = details.find((recipe) => recipe.name === name)
  if (!found) throw new Error(`No fixture recipe is called ${name}`)
  return found
}

/** A fake API. By default it answers every list with all the recipes. */
export const server = setupServer(
  http.get('/api/recipes', () => HttpResponse.json(recipes)),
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
