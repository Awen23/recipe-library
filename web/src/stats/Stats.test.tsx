import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { beforeAll, expect, test } from 'vitest'

import type { StatsResponse } from '../api/generated'

import { fakeRatings } from '../test/ratings'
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

function answerWith(changes: Partial<StatsResponse>) {
  server.use(
    http.get('/api/stats', () => HttpResponse.json({ ...stats, ...changes })),
  )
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
  expect(
    within(glance).getByRole('link', { name: '2 cooked' }),
  ).toHaveAttribute('href', '/?cooked=true')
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
  expect(interest.getByText('Cooked')).toBeInTheDocument()
  expect(
    interest.queryByRole('link', { name: /^Cooked/ }),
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
  expect(
    cooked.getByRole('link', { name: '2 of 12 recipes cooked' }),
  ).toHaveAttribute('href', '/?cooked=true')
  expect(
    cooked.getByText(
      (_, element) =>
        element?.tagName === 'P' &&
        element.textContent === '2 of 12 recipes cooked, 10 to go.',
    ),
  ).toBeInTheDocument()
})

test('which recipes count is kept in the URL and sent to the API', async () => {
  const queries = recordStatsQueries()
  const { router } = renderApp('/stats')
  const cooked = await section('Cooked so far')

  await userEvent.click(cooked.getByLabelText('Curious'))
  expect(router.state.location.searchStr).toBe('?curious=true')
  await userEvent.click(cooked.getByLabelText('Not rated yet'))
  expect(router.state.location.searchStr).toBe('?curious=true&unrated=false')

  await screen.findByText('17%')
  expect(queries).toContain('?include_curious=true&include_unrated=false')
  expect(queries[0]).toBe('?include_curious=false&include_unrated=true')
})

test('the choices come back from the URL', async () => {
  renderApp('/stats?curious=true')

  const cooked = await section('Cooked so far')
  expect(cooked.getByLabelText('Curious')).toBeChecked()
  expect(cooked.getByLabelText('Not rated yet')).toBeChecked()
})

test('an API that can’t be reached is said so', async () => {
  server.use(http.get('/api/stats', () => HttpResponse.error()))
  renderApp('/stats')

  expect(await screen.findByRole('alert')).toHaveTextContent(
    'The stats couldn’t be loaded',
  )
})

function channelNames(channels: Awaited<ReturnType<typeof section>>) {
  return channels
    .getAllByRole('listitem')
    .map((item) => item.querySelector('span')?.textContent)
}

test('top channels rank by videos saved, or by recipes cooked', async () => {
  answerWith({
    channels: [
      { channel: 'Amanda Ducks', videos: 3, cooked: 0 },
      { channel: 'Edgy Veg', videos: 5, cooked: 1 },
      { channel: 'Mina Rome', videos: 1, cooked: 2 },
    ],
  })
  renderApp('/stats')
  const channels = await section('Top channels')

  expect(channelNames(channels)).toEqual([
    'Edgy Veg',
    'Amanda Ducks',
    'Mina Rome',
  ])
  expect(channels.getAllByRole('listitem')[0]).toHaveTextContent('5 videos')
  expect(
    channels.getByText('Videos saved from 3 channels.'),
  ).toBeInTheDocument()

  // Only channels I've cooked from.
  await userEvent.click(channels.getByLabelText('Most cooked'))
  expect(channelNames(channels)).toEqual(['Mina Rome', 'Edgy Veg'])
  expect(channels.getAllByRole('listitem')[1]).toHaveTextContent(
    '1 recipe cooked',
  )
  expect(
    channels.getByText('Recipes cooked from 2 of 3 channels.'),
  ).toBeInTheDocument()
})

test('only the top 10 channels show, ties in the API’s order', async () => {
  answerWith({
    channels: Array.from({ length: 12 }, (_, index) => ({
      channel: `Channel ${String.fromCharCode(65 + index)}`,
      videos: index === 11 ? 9 : 2,
      cooked: 0,
    })),
  })
  renderApp('/stats')
  const channels = await section('Top channels')

  expect(channelNames(channels)).toEqual([
    'Channel L',
    ...'ABCDEFGHI'.split('').map((letter) => `Channel ${letter}`),
  ])
  expect(
    channels.getByText(
      'The top 10 of 12 channels account for 87% of saved videos.',
    ),
  ).toBeInTheDocument()
})

test('Shorts and long videos compare how much of each I’ve cooked', async () => {
  renderApp('/stats')
  const kinds = await section('Shorts vs long videos')

  // The test data: none of 2 from Shorts, 2 of 10 from long videos.
  expect(
    kinds.getByText('So far, only recipes from long videos have been cooked.'),
  ).toBeInTheDocument()
  expect(kinds.getByText('2 of 10 cooked')).toBeInTheDocument()
})

test('the more cooked kind of video is said by how much', async () => {
  answerWith({
    kinds: [
      { kind: 'short', counted: 10, cooked: 6 },
      { kind: 'long', counted: 20, cooked: 4 },
    ],
  })
  renderApp('/stats')
  const kinds = await section('Shorts vs long videos')

  expect(
    kinds.getByText(
      'Recipes from Shorts are 3× as likely to get cooked as ones from long videos.',
    ),
  ).toBeInTheDocument()
})

test('saving over time picks out the busiest month', async () => {
  answerWith({
    saved_by_month: [
      { month: '2025-12', videos: 4 },
      { month: '2026-01', videos: 1 },
      { month: '2026-02', videos: 9 },
    ],
  })
  renderApp('/stats')
  const saving = await section('Saving over time')

  expect(
    saving.getByText(
      'The busiest month was February 2026, with 9 videos saved.',
    ),
  ).toBeInTheDocument()
  expect(
    saving.getByRole('row', { name: 'January 2026 1' }),
  ).toBeInTheDocument()
})

test('months that tie for the busiest are all named', async () => {
  answerWith({
    saved_by_month: [
      { month: '2025-12', videos: 4 },
      { month: '2026-01', videos: 1 },
      { month: '2026-02', videos: 4 },
    ],
  })
  renderApp('/stats')
  const saving = await section('Saving over time')

  expect(
    saving.getByText(
      'The busiest months were December 2025 and February 2026, with 4 videos saved in each.',
    ),
  ).toBeInTheDocument()
})

test('a library with nothing saved or cooked says so', async () => {
  answerWith({
    channels: [],
    saved_by_month: [],
    kinds: [
      { kind: 'short', counted: 0, cooked: 0 },
      { kind: 'long', counted: 3, cooked: 0 },
    ],
    top_videos: [],
    cooked: 0,
    counted: 0,
    interests: stats.interests.map((level) => ({ ...level, count: 0 })),
    verdicts: stats.verdicts.map((level) => ({ ...level, count: 0 })),
  })
  renderApp('/stats')

  expect(
    (await section('Cooked so far')).getByText(
      'No recipe is marked to cook yet.',
    ),
  ).toBeInTheDocument()
  expect(
    (await section('Interest')).getByText('No recipe is marked to cook yet.'),
  ).toBeInTheDocument()
  expect(
    (await section('Verdicts')).getByText(
      'Once a recipe is cooked, how it went shows here.',
    ),
  ).toBeInTheDocument()

  expect(
    (await section('Top channels')).getByText('No channels yet.'),
  ).toBeInTheDocument()
  expect(
    (await section('Saving over time')).getByText(
      'No video says when it was saved.',
    ),
  ).toBeInTheDocument()
  const kinds = await section('Shorts vs long videos')
  expect(kinds.getByText('None to cook')).toBeInTheDocument()
  expect(kinds.queryByText(/likely|only cooked/)).not.toBeInTheDocument()
  expect(
    (await section('Videos with the most to cook')).getByText(
      'No recipe is marked to cook yet.',
    ),
  ).toBeInTheDocument()
})

test('the videos with the most to cook list their recipes and verdicts', async () => {
  renderApp('/stats')
  const videos = await section('Videos with the most to cook')

  const summary = videos.getByText(/1 of 6 cooked/)
  expect(summary).toHaveTextContent('1 of 6 cooked See recipes')
  await userEvent.click(summary)
  expect(
    videos.getAllByRole('link', {
      name: /on YouTube \(opens in a new tab\)$/,
    })[0],
  ).toHaveAttribute('href', expect.stringMatching(/^https:\/\/youtu\.be\//))
  const enchiladas = videos.getByRole('link', { name: 'Tofu enchiladas' })
  expect(enchiladas).toHaveAttribute('href', '/stats/recipes/7')
  expect(enchiladas.closest('li')).toHaveTextContent('Again, with changes')
  expect(
    videos.getByRole('link', { name: 'Tofu burger patties' }).closest('li'),
  ).toHaveTextContent('Not cooked yet')
})

test('a recipe opens over the stats, not the library, and closes back to them', async () => {
  const queries = recordStatsQueries()
  renderApp('/stats')
  const videos = await section('Videos with the most to cook')
  await userEvent.click(videos.getByText(/1 of 6 cooked/))

  await userEvent.click(
    videos.getByRole('link', { name: 'Tofu burger patties' }),
  )

  expect(
    await screen.findByRole('dialog', { name: 'Tofu burger patties' }),
  ).toBeInTheDocument()
  expect(
    screen.getByRole('heading', { level: 1, name: 'Stats' }),
  ).toBeInTheDocument()
  expect(screen.queryByRole('heading', { name: 'Library' })).toBeNull()

  await userEvent.click(screen.getByRole('button', { name: 'Close' }))

  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  // Not counted again: nothing changed.
  expect(queries).toHaveLength(1)
  // Still open where I left it.
  expect(
    (await section('Videos with the most to cook')).getByRole('link', {
      name: 'Tofu burger patties',
    }),
  ).toBeVisible()
})

test('counts again once a recipe rated over them is closed', async () => {
  fakeRatings()
  const queries = recordStatsQueries()
  renderApp('/stats')
  const videos = await section('Videos with the most to cook')
  await userEvent.click(videos.getByText(/1 of 6 cooked/))
  await userEvent.click(
    videos.getByRole('link', { name: 'Tofu burger patties' }),
  )
  const dialog = within(
    await screen.findByRole('dialog', { name: 'Tofu burger patties' }),
  )

  await userEvent.selectOptions(
    dialog.getByRole('combobox', { name: /^Verdict/ }),
    'regularly',
  )
  await userEvent.click(dialog.getByRole('button', { name: 'Close' }))

  await waitFor(() => expect(queries).toHaveLength(2))
})

test('untried channels are the ones I save from but haven’t cooked from', async () => {
  answerWith({
    channels: [
      { channel: 'Amanda Ducks', videos: 3, cooked: 0 },
      { channel: 'Edgy Veg', videos: 5, cooked: 1 },
      { channel: 'So Vegan', videos: 4, cooked: 0 },
    ],
  })
  renderApp('/stats')
  const channels = await section('Top channels')

  await userEvent.click(channels.getByLabelText('Untried'))
  expect(channelNames(channels)).toEqual(['So Vegan', 'Amanda Ducks'])
  expect(
    channels.getByText('Nothing cooked yet from 2 of 3 channels.'),
  ).toBeInTheDocument()
})

test('the donuts open with what they add up to', async () => {
  renderApp('/stats')

  expect(
    (await section('Verdicts')).getByText(
      '2 of 2 cooked recipes are worth making again.',
    ),
  ).toBeInTheDocument()
  expect(
    (await section('Interest')).getByText(
      '1 recipe marked want to cook, and 1 curious.',
    ),
  ).toBeInTheDocument()
})

test('every recipe I mean to cook, cooked, leaves none to go', async () => {
  answerWith({ cooked: 12, counted: 12 })
  renderApp('/stats')

  expect(
    (await section('Cooked so far')).getByText(
      (_, element) =>
        element?.tagName === 'P' &&
        element.textContent === '12 of 12 recipes cooked.',
    ),
  ).toBeInTheDocument()
})

test('with no channel cooked from, every one is untried', async () => {
  answerWith({
    channels: [
      { channel: 'Amanda Ducks', videos: 3, cooked: 0 },
      { channel: 'So Vegan', videos: 4, cooked: 0 },
    ],
  })
  renderApp('/stats')
  const channels = await section('Top channels')

  await userEvent.click(channels.getByLabelText('Untried'))
  expect(
    channels.getByText('Nothing cooked yet from any of 2 channels.'),
  ).toBeInTheDocument()
})
