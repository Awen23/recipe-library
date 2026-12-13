import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { renderApp } from '../test/render'
import { fakeRatings } from '../test/ratings'
import { recipeNamed } from '../test/server'

const idOf = (name: string) => recipeNamed(name).id

describe('a recipe’s details', () => {
  it('open from its card, keeping the search, and close back to it', async () => {
    const { router } = renderApp('/?search=stew')

    await userEvent.click(
      await screen.findByRole('link', { name: 'Peanut sweet potato stew' }),
    )
    const dialog = await screen.findByRole('dialog', {
      name: 'Peanut sweet potato stew',
    })
    expect(router.state.location.href).toBe(
      `/recipes/${idOf('Peanut sweet potato stew')}?search=stew`,
    )

    await userEvent.click(within(dialog).getByRole('button', { name: 'Close' }))

    await waitFor(() =>
      expect(router.state.location.href).toBe('/?search=stew'),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('list the ingredients, the method in steps, and where they came from', async () => {
    renderApp(`/recipes/${idOf('Blueberry baked oatmeal')}`)

    const dialog = await screen.findByRole('dialog', {
      name: 'Blueberry baked oatmeal',
    })
    const [ingredients, method] = within(dialog).getAllByRole('list')
    expect(within(ingredients).getAllByRole('listitem')).toHaveLength(11)
    expect(within(method).getAllByRole('listitem')).toHaveLength(3)
    expect(
      within(dialog).getByText(/linked in the description/),
    ).toBeInTheDocument()
  })

  it('say when no ingredient list was found', async () => {
    renderApp(`/recipes/${idOf('Spicy seitan sausage')}`)

    expect(
      await screen.findByText('No ingredient list was found with the video.'),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('heading', { name: 'Method' }),
    ).not.toBeInTheDocument()
  })

  it('close with Escape', async () => {
    const { router } = renderApp(`/recipes/${idOf('Tofu enchiladas')}`)
    await screen.findByRole('dialog', { name: 'Tofu enchiladas' })

    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(router.state.location.href).toBe('/'))
  })

  it('say when there’s no such recipe', async () => {
    renderApp('/recipes/999')

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'There’s no recipe with this ID.',
    )
  })
  it('can be rated, which the card behind shows too', async () => {
    fakeRatings()
    renderApp()
    await userEvent.click(
      await screen.findByRole('link', { name: 'Tofu burger patties' }),
    )
    const dialog = within(await screen.findByRole('dialog'))

    await userEvent.click(
      await dialog.findByRole('button', { name: 'Want to cook' }),
    )

    const pressed = screen.getAllByRole('button', {
      name: 'Want to cook',
      pressed: true,
    })
    expect(pressed).toHaveLength(2)
  })
})
