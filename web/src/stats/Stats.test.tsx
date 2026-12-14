import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeAll, expect, test } from 'vitest'

import { renderApp } from '../test/render'
import { server, stats } from '../test/server'

// The page loads when first opened; load it once, not inside the first test.
beforeAll(() => import('./Stats'))

function recordStatsQueries(): string[] {
  const queries: string[] = []
  server.use(
    http.get('/api/stats', ({ request }) => {
      queries.push(new URL(request.url).search)
      return HttpResponse.json(stats)
    }),
  )
  return queries
}

async function section(name: string) {
  const heading = await screen.findByRole('heading', { name })
  return within(heading.closest('section')!)
}

test('the headline numbers come first', async () => {
  renderApp('/stats')

  const glance = (await screen.findByText('videos saved')).closest('dl')!
  expect(within(glance).getByText('5')).toBeInTheDocument()
  expect(within(glance).getByText('14')).toBeInTheDocument()
  expect(within(glance).getByRole('link', { name: '2' })).toHaveAttribute(
    'href',
    '/?cooked=true',
  )
})

test('each part of a donut opens those recipes in the library', async () => {
  renderApp('/stats')

  const interest = await section('Interest')
  expect(
    interest.getByRole('link', { name: 'Want to cook: 1, 7%' }),
  ).toHaveAttribute('href', '/?interest=want_to_cook')
  expect(
    interest.getByRole('link', { name: 'Not rated yet: 9, 64%' }),
  ).toHaveAttribute('href', '/?rated=false')

  // Cooked without an interest: the library has no list of just those.
  expect(interest.getByText('Cooked, no interest set')).toBeInTheDocument()
  expect(
    interest.queryByRole('link', { name: /Cooked, no interest set/ }),
  ).not.toBeInTheDocument()

  const verdicts = await section('Verdicts')
  expect(
    verdicts.getByRole('link', { name: 'Again, with changes: 1, 50%' }),
  ).toHaveAttribute('href', '/?verdict=with_changes')
})

test('the cooked share counts the recipes I mean to cook', async () => {
  renderApp('/stats')

  const cooked = await section('Cooked so far')
  expect(cooked.getByText('17%')).toBeInTheDocument() // 2 of 12
  expect(cooked.getByRole('link', { name: '2 recipes' })).toHaveAttribute(
    'href',
    '/?cooked=true',
  )
  expect(
    cooked.getByText(
      (_, element) =>
        element?.tagName === 'P' &&
        element.textContent === '2 recipes cooked, of the 12 I mean to cook.',
    ),
  ).toBeInTheDocument()
})

test('which recipes count is kept in the URL and sent to the API', async () => {
  const queries = recordStatsQueries()
  const { router } = renderApp('/stats')
  const cooked = await section('Cooked so far')

  await userEvent.click(cooked.getByLabelText('Count curious recipes'))
  expect(router.state.location.searchStr).toBe('?curious=true')
  await userEvent.click(cooked.getByLabelText('Count unrated recipes'))
  expect(router.state.location.searchStr).toBe('?curious=true&unrated=false')

  await screen.findByText('17%')
  expect(queries).toContain('?include_curious=true&include_unrated=false')
  expect(queries[0]).toBe('?include_curious=false&include_unrated=true')
})

test('the choices come back from the URL', async () => {
  renderApp('/stats?curious=true')

  const cooked = await section('Cooked so far')
  expect(cooked.getByLabelText('Count curious recipes')).toBeChecked()
  expect(cooked.getByLabelText('Count unrated recipes')).toBeChecked()
})

test('an API that can’t be reached is said so', async () => {
  server.use(http.get('/api/stats', () => HttpResponse.error()))
  renderApp('/stats')

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The stats couldn’t be loaded',
  )
})
