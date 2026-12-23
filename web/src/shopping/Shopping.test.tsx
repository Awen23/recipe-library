import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { fakeRatings } from '../test/ratings'
import { renderApp } from '../test/render'
import { emptyList, plan, recipeNamed, server, shopping } from '../test/server'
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

  it('leaves out the recipe’s name when only one has a list', async () => {
    const [stew, , sausage] = shopping.recipes
    fakeShopping({ ...shopping, recipes: [stew, sausage] })
    renderApp('/shopping')

    expect(await row('Olive oil')).not.toHaveTextContent('Peanut sweet potato')
  })

  it('opens a recipe without ingredients over the list, and closes back to it', async () => {
    fakeShopping()
    const user = userEvent.setup()
    const { router } = renderApp('/shopping')
    const link = await screen.findByRole('link', {
      name: 'Spicy seitan sausage',
    })
    expect(link.parentElement).toHaveTextContent(
      'No ingredient list for Spicy seitan sausage. Tap it to write it.',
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

  it('shows what a list I write needs, once it’s saved', async () => {
    fakeShopping()
    const sausage = recipeNamed('Spicy seitan sausage')
    server.use(
      http.get('/api/recipes/:id', () => HttpResponse.json(sausage)),
      http.put('/api/recipes/:id/ingredients', () => {
        const [first] = shopping.items
        fakeShopping({
          ...shopping,
          items: [{ ...first, ingredient_id: 999, name: 'Smoked paprika' }],
          without_ingredients: [],
        })
        return HttpResponse.json({
          ...sausage,
          ingredients: [{ text: 'smoked paprika', note: false }],
          ingredients_by_me: true,
        })
      }),
    )
    const user = userEvent.setup()
    renderApp('/shopping')
    await user.click(await screen.findByRole('link', { name: sausage.name }))
    const dialog = within(await screen.findByRole('dialog'))

    await user.type(
      await dialog.findByRole('textbox', { name: 'Ingredients' }),
      'smoked paprika',
    )
    await user.click(dialog.getByRole('button', { name: 'Save ingredients' }))
    await dialog.findByText('smoked paprika')
    await user.click(dialog.getByRole('button', { name: 'Close' }))

    expect(await row('Smoked paprika')).toBeInTheDocument()
    expect(screen.queryByText(/No ingredient list for/)).toBeNull()
  })

  it('gives back what I typed if it can’t be added, whatever I tap next', async () => {
    // It fails only once something else has been tapped.
    let failNow = () => {}
    const tapped = new Promise<void>((resolve) => (failNow = resolve))
    fakeShopping()
    server.use(
      http.post('/api/shopping/items', async () => {
        await tapped
        return HttpResponse.json({}, { status: 500 })
      }),
    )
    const user = userEvent.setup()
    renderApp('/shopping')
    const oil = await row('Olive oil')

    await user.type(screen.getByRole('textbox'), 'bread{Enter}')
    await user.click(oil)
    failNow()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'A change to the list couldn’t be saved.',
    )
    expect(screen.getByRole('textbox')).toHaveValue('bread')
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
    const verdict = await dialog.findByRole('combobox', { name: /^Rate/ })
    // The API leaves out a cooked recipe.
    fakeShopping({
      ...shopping,
      recipes: shopping.recipes.filter((r) => r.id !== 2),
      without_ingredients: [],
    })

    await user.selectOptions(verdict, 'Regularly')
    await user.click(dialog.getByRole('button', { name: 'Close' }))

    await waitFor(() =>
      expect(screen.queryByText(/No ingredient list for/)).toBeNull(),
    )
  })

  it('keeps optional ones and those left from last time apart, and ticked ones folded', async () => {
    fakeShopping()
    renderApp('/shopping')

    const optional = await screen.findByRole('region', { name: 'Optional' })
    expect(
      within(optional).getByRole('button', { name: 'Sriracha' }),
    ).toBeVisible()
    expect(
      within(
        screen.getByRole('region', { name: 'Left from last time' }),
      ).getByRole('button', { name: 'Milk' }),
    ).toBeVisible()
    const ticked = screen.getByText('Ticked (2)').closest('details')!
    expect(ticked).not.toHaveAttribute('open')
    expect(
      within(ticked).getByRole('button', { name: 'Garlic, 9 cloves' }),
    ).toBeInTheDocument()
  })

  it('names the recipe alone when only one needs it', async () => {
    fakeShopping()
    renderApp('/shopping')

    expect(await row('Passata')).toHaveTextContent(/Hearty vegan lasagne$/)
  })

  it('ticks a row when tapped, and unticks it', async () => {
    const sent = fakeShopping()
    renderApp('/shopping')
    const id = shopping.items.find((i) => i.name === 'Olive oil')!.ingredient_id

    await userEvent.click(await row('Olive oil'))

    // Held where it is, in case it was a mistake, then folded away.
    expect(await row('Olive oil')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('Ticked (2)')).toBeInTheDocument()
    expect(
      await screen.findByText('Ticked (3)', undefined, { timeout: 3000 }),
    ).toBeInTheDocument()
    // Focus stays where the row was, on the row after it.
    await waitFor(() =>
      expect(document.activeElement).toHaveAccessibleName(/^Onions/),
    )
    await userEvent.click(await row('Olive oil'))
    await waitFor(() => expect(sent).toEqual([`tick ${id}`, `untick ${id}`]))
  })

  it('adds anything, even with nothing planned, and removes it in Edit', async () => {
    const sent = fakeShopping(emptyList)
    const user = userEvent.setup()
    renderApp('/shopping')
    await screen.findByText(/Nothing to buy/)

    await user.type(
      screen.getByRole('textbox', { name: 'Add something to the list' }),
      'kitchen roll{Enter}',
    )

    expect(await row('kitchen roll')).toBeVisible()
    expect(screen.getByRole('textbox')).toHaveValue('')
    expect(screen.getByText('Added kitchen roll')).toBeInTheDocument()
    await user.type(screen.getByRole('textbox'), 'Kitchen roll{Enter}')
    expect(
      screen.getByText('Kitchen roll is already on the list'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Edit' }))
    await user.click(
      screen.getByRole('button', { name: 'Remove kitchen roll' }),
    )
    expect(await screen.findByText(/Nothing to buy/)).toBeInTheDocument()
    expect(sent).toEqual(['add kitchen roll', 'remove own 100'])
  })

  it('puts back what I typed when it can’t be saved', async () => {
    server.use(
      http.post('/api/shopping/items', () =>
        HttpResponse.json({}, { status: 500 }),
      ),
    )
    renderApp('/shopping')

    await userEvent.type(
      await screen.findByRole('textbox'),
      'kitchen roll{Enter}',
    )

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'couldn’t be saved',
    )
    expect(screen.getByRole('textbox')).toHaveValue('kitchen roll')
  })

  it('renames a row in Edit, and can show what it was merged with apart', async () => {
    const sent = fakeShopping()
    const user = userEvent.setup()
    renderApp('/shopping')
    const id = shopping.items.find((i) => i.name === 'Passata')!.ingredient_id
    await user.click(await screen.findByRole('button', { name: 'Edit' }))

    await user.click(screen.getByRole('button', { name: 'Rename Passata' }))
    const box = screen.getByRole('combobox', { name: 'Show Passata as' })
    // What it was called is selected, so typing replaces it.
    await user.type(box, 'Tomato passata{Enter}', {
      initialSelectionStart: 0,
      initialSelectionEnd: 7,
    })

    const rename = await screen.findByRole('button', {
      name: 'Rename Tomato passata',
    })
    await waitFor(() => expect(rename).toHaveFocus())
    await user.click(rename)
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(
      await screen.findByRole('button', { name: 'Rename Passata' }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(sent).toEqual([`rename ${id} Tomato passata`, `unmerge ${id}`]),
    )
  })

  it('links to a row’s recipes in Edit', async () => {
    fakeShopping()
    renderApp('/shopping')

    await userEvent.click(await screen.findByRole('button', { name: 'Edit' }))

    expect(
      screen.getByRole('link', { name: 'Hearty vegan lasagne: 1 tbsp' }),
    ).toHaveAttribute('href', expect.stringContaining('/shopping/recipes/'))
  })

  it('keeps what isn’t ticked for next time, and undoes it', async () => {
    const sent = fakeShopping(shopping, plan)
    const user = userEvent.setup()
    renderApp('/shopping')
    await user.click(
      await screen.findByRole('button', { name: 'Done shopping' }),
    )
    const asking = screen.getByRole('group', { name: 'What isn’t ticked' })
    expect(asking).toHaveTextContent(/things aren’t ticked: .+ and \d+ more/)
    expect(sent).toEqual([])

    await user.click(
      within(asking).getByRole('button', { name: 'Keep them for next time' }),
    )

    expect(await screen.findByText('Shopping done')).toHaveFocus()
    expect(
      within(
        screen.getByRole('region', { name: 'Left from last time' }),
      ).getByRole('button', { name: /^Passata/ }),
    ).toBeInTheDocument()
    // Nothing new to shop for yet.
    expect(screen.queryByRole('button', { name: 'Done shopping' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Undo' }))
    expect(await screen.findByText('Ticked (2)')).toBeInTheDocument()
    expect(screen.queryByText('Shopping done')).toBeNull()
    expect(sent).toEqual(['done, keeping', 'undo done 2026-12-13T12:00:00.5'])
  })

  it('stops asking once the rest is ticked', async () => {
    fakeShopping({ ...emptyList, own_items: shopping.own_items })
    const user = userEvent.setup()
    renderApp('/shopping')
    await user.click(
      await screen.findByRole('button', { name: 'Done shopping' }),
    )

    await user.click(await row('bin bags'))
    await user.click(await row('Milk'))
    await user.type(screen.getByRole('textbox'), 'bread{Enter}')

    expect(await row('bread')).toBeInTheDocument()
    expect(screen.queryByText(/isn’t ticked/)).toBeNull()
    expect(screen.getByRole('textbox')).toHaveFocus()
  })

  it('drops what isn’t ticked if I don’t need it', async () => {
    const sent = fakeShopping(shopping, plan)
    const user = userEvent.setup()
    renderApp('/shopping')
    await user.click(
      await screen.findByRole('button', { name: 'Done shopping' }),
    )

    await user.click(screen.getByRole('button', { name: 'I don’t need them' }))

    expect(await screen.findByText(/Nothing to buy/)).toBeInTheDocument()
    expect(sent).toEqual(['done'])
  })

  it('is one tap from any page', async () => {
    renderApp('/plan')

    await userEvent.click(await screen.findByRole('link', { name: 'Shopping' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Shopping' }),
    ).toBeInTheDocument()
  })
})
