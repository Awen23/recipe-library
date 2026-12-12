import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

import type { RecipeSummaryResponse } from '../api/generated'
import recipesJson from './recipes.json'

/** What `GET /api/recipes` sends for the API tests' fixtures: 14 real recipes.
 * `api/tests/test_api.py` checks it's up to date, and says how to rewrite it. */
export const recipes = recipesJson as RecipeSummaryResponse[]

/** A fake API. By default it answers every list with all the recipes. */
export const server = setupServer(
  http.get('/api/recipes', () => HttpResponse.json(recipes)),
)
