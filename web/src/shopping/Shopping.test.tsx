import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { fakePlan } from '../test/plan'
import { fakeRatings } from '../test/ratings'
import { card, renderApp } from '../test/render'
import { plan, shopping } from '../test/server'
import { fakeShopping } from '../test/shopping'

const row = (name: string) =>
  screen.findByRole('button', { name: new RegExp(`^${name}(,|$)`) })

describe('the shopping list', () => {
  it('adds up what each recipe needs', async () => {
    fakeShopping()
    renderApp('/shopping')

    const oil = await row('Olive oil')

    expect(oil).toHaveTextContent('Olive oil 2 tbsp')
    expect(oil).toHaveTextContent(
      'Peanut sweet potato stew: 1 tbsp · Hearty vegan lasagne: 1 tbsp',
    )
  })

  it('opens a recipe without ingredients over the list, and closes back to it', async () => {
    fakeShopping()
    const user = userEvent.setup()
    const { router } = renderApp('/shopping')
    const link = await screen.findByRole('link', {
      name: 'Spicy seitan sausage',
    })
    expect(link.parentElement).toHaveTextContent(
      'No ingredients were found for Spicy seitan sausage: check its recipe.',
    )

    await user.click(link)

    const dialog = await screen.findByRole('dialog')
    expect(router.state.location.pathname).toBe(link.getAttribute('href'))
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    await waitFor(() =>
      expect(router.state.location.pathname).toBe('/shopping'),
    )
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('drops a recipe given a verdict in its dialog', async () => {
    fakeRatings()
    fakeShopping()
    const user = userEvent.setup()
    renderApp('/shopping')
    await user.click(
      await screen.findByRole('link', { name: 'Spicy seitan sausage' }),
    )
    const dialog = within(await screen.findByRole('dialog'))
    const verdict = await dialog.findByRole('combobox', { name: /^Verdict/ })
    // The API leaves out a cooked recipe.
    fakeShopping({
      ...shopping,
      recipes: shopping.recipes.filter((r) => r.id !== 2),
      without_ingredients: [],
    })

    await user.selectOptions(verdict, 'regularly')
    await user.click(dialog.getByRole('button', { name: 'Close' }))

    await waitFor(() =>
      expect(screen.queryByText(/No ingredients were found/)).toBeNull(),
    )
  })

  it('keeps optional ones apart, and ticked ones folded at the bottom', async () => {
    fakeShopping()
    renderApp('/shopping')

    const optional = await screen.findByRole('region', { name: 'Optional' })
    expect(
      within(optional).getByRole('button', { name: 'Sriracha' }),
    ).toBeVisible()
    const ticked = screen.getByText('Ticked (2)').closest('details')!
    expect(ticked).not.toHaveAttribute('open')
    expect(
      within(ticked).getByRole('button', { name: 'Garlic, 9 cloves, have it' }),
    ).toHaveTextContent('have it')
  })

  it('ticks a row as bought when tapped, and unticks it', async () => {
    const sent = fakeShopping()
    renderApp('/shopping')
    const id = shopping.items.find((i) => i.name === 'Olive oil')!.ingredient_id

    await userEvent.click(await row('Olive oil'))

    expect(await screen.findByText('Ticked (3)')).toBeInTheDocument()
    expect(await row('Olive oil')).toHaveAttribute('aria-pressed', 'true')
    // Focus stays where the row was, on the row after it.
    await waitFor(() =>
      expect(document.activeElement).toHaveAccessibleName(/^Onions/),
    )
    await userEvent.click(await row('Olive oil'))
    await waitFor(() => expect(sent).toEqual([`bought ${id}`, `untick ${id}`]))
  })

  it('ticks a row as one I have', async () => {
    const sent = fakeShopping()
    renderApp('/shopping')
    const id = shopping.items.find((i) => i.name === 'Olive oil')!.ingredient_id

    await userEvent.click(
      await screen.findByRole('button', { name: 'Have it: Olive oil' }),
    )

    await waitFor(() => expect(sent).toEqual([`have ${id}`]))
  })

  it('renames a row, and can show what it was merged with apart again', async () => {
    const sent = fakeShopping()
    renderApp('/shopping')
    const id = shopping.items.find((i) => i.name === 'Passata')!.ingredient_id

    await userEvent.click(
      await screen.findByRole('button', { name: 'Rename Passata' }),
    )
    const box = screen.getByRole('combobox', { name: 'Show Passata as' })
    await userEvent.clear(box)
    await userEvent.type(box, 'Tomato passata{Enter}')

    expect(await row('Tomato passata')).toBeInTheDocument()
    await userEvent.click(
      screen.getAllByRole('button', { name: 'Rename Tomato passata' })[0],
    )
    await userEvent.click(screen.getByRole('button', { name: 'Show apart' }))
    expect(await row('Passata')).toBeInTheDocument()
    await waitFor(() =>
      expect(sent).toEqual([`rename ${id} Tomato passata`, `unmerge ${id}`]),
    )
  })

  it('asks before Done shopping with rows unticked', async () => {
    const sent = fakeShopping(shopping, plan)
    renderApp('/shopping')

    await userEvent.click(
      await screen.findByRole('button', { name: 'Done shopping' }),
    )
    const toBuy = shopping.items.filter((i) => !i.tick && !i.optional).length
    const asking = screen.getByRole('group', { name: 'Done shopping?' })
    expect(asking).toHaveTextContent(`${toBuy} things aren’t ticked.`)
    expect(sent).toEqual([])

    await userEvent.click(
      within(asking).getByRole('button', { name: 'Done anyway' }),
    )

    expect(await screen.findByText(/Nothing to shop for/)).toBeInTheDocument()
    expect(sent).toEqual(['done'])
  })

  it('is opened from the plan, which marks what’s to shop for', async () => {
    fakePlan()
    fakeShopping()
    renderApp('/plan')
    expect(
      (await card('Raspberry oat bars')).getByText('To shop for'),
    ).toBeInTheDocument()
    expect(
      (await card('Tofu enchiladas')).queryByText('To shop for'),
    ).toBeNull()

    await userEvent.click(
      await screen.findByRole('link', { name: 'Shopping list' }),
    )

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Shopping' }),
    ).toBeInTheDocument()
  })
})
