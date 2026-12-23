import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { fakePlan } from '../test/plan'
import { renderApp } from '../test/render'
import { fakeRatings } from '../test/ratings'
import { plan, recipeNamed, server } from '../test/server'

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
      await screen.findByText(/No list was found with the video/),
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

  it('can be rated in one menu, which the card behind shows too', async () => {
    fakeRatings()
    renderApp()
    await userEvent.click(
      await screen.findByRole('link', { name: 'Tofu burger patties' }),
    )
    const dialog = within(await screen.findByRole('dialog'))
    const rate = await dialog.findByRole('combobox', {
      name: 'Rate Tofu burger patties',
    })
    await waitFor(() => expect(rate).toBeEnabled())
    expect(rate).toHaveDisplayValue('Rate it')

    await userEvent.selectOptions(rate, 'Want to cook')

    expect(rate).toHaveDisplayValue('Want to cook')
    expect(
      screen.getByRole('button', { name: 'Want to cook', pressed: true }),
    ).toBeInTheDocument()
  })

  it('take back a verdict when I say I haven’t cooked it', async () => {
    const { id } = recipeNamed('Tofu burger patties')
    const sent = fakeRatings({ rated: [{ id, verdict: 'not_again' }] })
    renderApp(`/recipes/${id}`)
    const rate = await screen.findByRole('combobox', { name: /^Rate/ })
    await waitFor(() => expect(rate).toBeEnabled())
    expect(rate).toHaveDisplayValue('Cooked: Not again')

    await userEvent.selectOptions(rate, 'Curious')

    await waitFor(() => expect(rate).toHaveDisplayValue('Curious'))
    await waitFor(() =>
      expect(sent).toEqual([
        { id, interest: 'curious' },
        { id, verdict: null },
      ]),
    )
  })

  it('ask whether it’s cooked once it’s planned, and undo taking it off', async () => {
    const [first] = plan
    const sent = fakePlan([{ ...first, shopped_at: '2026-12-12T10:00:00' }])
    renderApp(`/recipes/${first.id}`)
    const cook = await screen.findByRole<HTMLSelectElement>('combobox', {
      name: `Cooked ${first.name}?`,
    })
    // The button beside it does that.
    expect([...cook.options].map((o) => o.text)).not.toContain(
      'Not making it: take it off',
    )
    const dialog = within(await screen.findByRole('dialog'))

    await userEvent.click(dialog.getByRole('button', { name: /^On the plan/ }))
    await userEvent.click(
      await dialog.findByRole('button', { name: /^Add to plan/ }),
    )

    expect(
      await dialog.findByRole('button', { name: /^On the plan/ }),
    ).toHaveTextContent('Take off plan')
    await waitFor(() =>
      expect(sent).toEqual([`remove ${first.id}`, `restore ${first.id}`]),
    )
  })

  describe('without an ingredient list', () => {
    const sausage = recipeNamed('Spicy seitan sausage')

    /** A fake API that keeps the list I write. */
    function fakeWriting({ fail = false } = {}) {
      let stored = sausage
      const sent: string[][] = []
      server.use(
        http.get('/api/recipes/:id', () => HttpResponse.json(stored)),
        http.put('/api/recipes/:id/ingredients', async ({ request }) => {
          const { lines } = (await request.json()) as { lines: string[] }
          sent.push(lines)
          if (fail) return HttpResponse.json({}, { status: 500 })
          stored = {
            ...stored,
            ingredients: lines.map((text) => ({ text, note: false })),
            has_ingredients: true,
            ingredients_by_me: true,
          }
          return HttpResponse.json(stored)
        }),
      )
      return sent
    }

    it('let me write one, and change it later', async () => {
      const sent = fakeWriting()
      const user = userEvent.setup()
      renderApp(`/recipes/${sausage.id}`)
      const save = await screen.findByRole('button', {
        name: 'Save ingredients',
      })
      expect(save).toBeDisabled()

      await user.type(
        screen.getByRole('textbox', { name: 'Ingredients' }),
        '2 cucumbers{Enter}salt',
      )
      await user.click(save)

      expect(await screen.findByText('2 cucumbers')).toHaveRole('listitem')
      const edit = screen.getByRole('button', { name: 'Edit ingredients' })
      expect(edit).toHaveFocus()
      await user.click(edit)
      const box = screen.getByRole('textbox', { name: 'Ingredients' })
      expect(box).toHaveValue('2 cucumbers\nsalt')
      expect(box).toHaveFocus()
      await user.type(box, '{Enter}lime')
      await user.click(screen.getByRole('button', { name: 'Save ingredients' }))
      expect(await screen.findByText('lime')).toHaveRole('listitem')
      expect(sent).toEqual([
        ['2 cucumbers', 'salt'],
        ['2 cucumbers', 'salt', 'lime'],
      ])
    })

    it('keep what I typed when it can’t be saved, even if I close it', async () => {
      fakeWriting({ fail: true })
      const user = userEvent.setup()
      sessionStorage.clear()
      const { router } = renderApp(`/recipes/${sausage.id}`)
      await user.type(
        await screen.findByRole('textbox', { name: 'Ingredients' }),
        '2 cucumbers',
      )
      await user.click(screen.getByRole('button', { name: 'Save ingredients' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(
        'couldn’t be saved',
      )
      await user.click(screen.getByRole('button', { name: 'Close' }))
      await waitFor(() => expect(router.state.location.pathname).toBe('/'))

      await router.navigate({
        to: '/recipes/$id',
        params: { id: sausage.id },
      })

      expect(
        await screen.findByRole('textbox', { name: 'Ingredients' }),
      ).toHaveValue('2 cucumbers')
      expect(screen.getByText(/Not saved yet/)).toBeInTheDocument()
      sessionStorage.clear()
    })
  })
})
