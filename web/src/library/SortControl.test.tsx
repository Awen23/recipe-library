import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { renderApp } from '../test/render'
import { recordQueries } from '../test/server'

describe('sorting', () => {
  it('asks for the sort chosen, and either way round', async () => {
    const queries = recordQueries()
    const { router } = renderApp()

    await userEvent.selectOptions(
      await screen.findByRole('combobox', { name: 'Sort by' }),
      'Interest',
    )
    await userEvent.click(screen.getByRole('button', { name: /Keenest first/ }))

    expect(router.state.location.searchStr).toBe(
      '?sort=interest&descending=true',
    )
    await waitFor(() =>
      expect(queries.at(-1)).toBe('?sort=interest&descending=true'),
    )
    expect(
      screen.getByRole('button', { name: /Least keen first/ }),
    ).toHaveAttribute('aria-pressed', 'true')
  })

  it('starts with the recipes added to the playlist last', async () => {
    const queries = recordQueries()
    const { router } = renderApp()

    expect(
      await screen.findByRole('combobox', { name: 'Sort by' }),
    ).toHaveDisplayValue('Recently added')
    await userEvent.click(screen.getByRole('button', { name: /Newest first/ }))

    expect(router.state.location.searchStr).toBe('?descending=true')
    await waitFor(() =>
      expect(queries.at(-1)).toBe('?sort=added&descending=true'),
    )
    expect(screen.getByRole('button', { name: /Oldest first/ })).toBeVisible()
  })
})
