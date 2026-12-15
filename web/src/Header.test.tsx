import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, expect, test } from 'vitest'

import { renderApp } from './test/render'

// The stats page loads when first opened; load it before the tests.
beforeAll(() => import('./stats/Stats'))

async function navLink(name: string) {
  const nav = await screen.findByRole('navigation', { name: 'Pages' })
  return within(nav).getByRole('link', { name })
}

test('the library is the current page, with a recipe open too', async () => {
  renderApp('/recipes/1')

  expect(await navLink('Library')).toHaveAttribute('aria-current', 'page')
  expect(await navLink('Stats')).not.toHaveAttribute('aria-current')
})

test('the nav goes to the stats, and back to the whole library', async () => {
  const { router } = renderApp('/?search=oats')
  expect(await navLink('Library')).toHaveAttribute('aria-current', 'page')

  await userEvent.click(await navLink('Stats'))
  expect(router.state.location.pathname).toBe('/stats')
  expect(await navLink('Stats')).toHaveAttribute('aria-current', 'page')
  expect(await navLink('Library')).not.toHaveAttribute('aria-current')
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Stats' }),
  ).toBeInTheDocument()

  await userEvent.click(await navLink('Library'))
  expect(router.state.location.pathname).toBe('/')
  expect(router.state.location.search).toEqual({})
  expect(
    await screen.findByRole('heading', { level: 1, name: 'Library' }),
  ).toBeInTheDocument()
})
