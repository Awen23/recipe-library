import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'

import type { RecipeSummaryResponse } from '../api/generated'
import recipesJson from './recipes.json'

/** The API's answer for the test fixtures' 14 recipes, from `GET /recipes`. */
export const recipes = recipesJson as RecipeSummaryResponse[]

/** A fake API. By default it answers every list with all the recipes. */
export const server = setupServer(
  http.get('/api/recipes', () => HttpResponse.json(recipes)),
)
