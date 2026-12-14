import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'

import { renderApp } from './test/render'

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
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Stats')

  await userEvent.click(await navLink('Library'))
  expect(router.state.location.pathname).toBe('/')
  expect(router.state.location.search).toEqual({})
  expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Library')
})
