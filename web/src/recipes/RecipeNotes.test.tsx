import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { fakeRatings } from '../test/ratings'
import { renderApp } from '../test/render'
import { recipeNamed } from '../test/server'

const patties = recipeNamed('Tofu burger patties').id

async function findNotes() {
  const dialog = within(await screen.findByRole('dialog'))
  return dialog.findByRole('textbox', { name: 'Notes' })
}

async function openNotes(id = patties) {
  const app = renderApp(`/recipes/${id}`)
  return { ...app, notes: await findNotes() }
}

/** Long enough for a save that was wrongly started to be sent. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 50))

// Not from the data: made-up notes.
describe('a recipe’s notes', () => {
  it('are saved on leaving the box', async () => {
    const sent = fakeRatings()
    const { notes } = await openNotes()
    await userEvent.type(notes, 'Too salty: halve the soy sauce')

    await userEvent.tab()

    expect(await screen.findByText('Saved')).toHaveRole('status')
    expect(sent).toEqual([
      { id: patties, notes: 'Too salty: halve the soy sauce' },
    ])
  })

  it('are saved when the recipe is closed with Escape', async () => {
    const sent = fakeRatings()
    const { notes } = await openNotes()
    await userEvent.type(notes, 'Bake, don’t fry')

    await userEvent.keyboard('{Escape}')
    await settle()

    expect(sent).toEqual([{ id: patties, notes: 'Bake, don’t fry' }])
  })

  it('are sent once when the box is left by closing the recipe', async () => {
    const sent = fakeRatings({ saveMs: 20 })
    const { notes } = await openNotes()
    await userEvent.type(notes, 'Bake, don’t fry')

    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await settle()

    expect(sent).toEqual([{ id: patties, notes: 'Bake, don’t fry' }])
  })

  it('aren’t sent when they haven’t changed', async () => {
    const sent = fakeRatings()
    const { notes } = await openNotes()
    await userEvent.click(notes)

    await userEvent.tab()
    await settle()

    expect(sent).toEqual([])
  })

  it('are saved in the order they were written', async () => {
    const sent = fakeRatings({ saveMs: 30 })
    const { notes } = await openNotes()
    await userEvent.type(notes, 'Too salty')
    await userEvent.tab()

    await userEvent.type(notes, ', and dry')
    await userEvent.tab()

    expect(await screen.findByText('Saved')).toBeInTheDocument()
    expect(sent).toEqual([
      { id: patties, notes: 'Too salty' },
      { id: patties, notes: 'Too salty, and dry' },
    ])
  })

  it('say when they couldn’t be saved, and keep what was typed', async () => {
    fakeRatings({ fail: true })
    const { notes } = await openNotes(recipeNamed('Tofu enchiladas').id)
    await userEvent.type(notes, 'Needs more garlic')

    await userEvent.tab()

    expect(await screen.findByText(/Your notes couldn’t be saved/)).toHaveRole(
      'status',
    )
    expect(notes).toHaveValue('Needs more garlic')
  })

  it('that couldn’t be saved on closing are there when it’s opened again', async () => {
    fakeRatings({ fail: true })
    const lasagne = recipeNamed('Hearty vegan lasagne').id
    const { notes, router } = await openNotes(lasagne)
    await userEvent.type(notes, 'Needs more garlic')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    await settle()

    await router.navigate({ to: '/recipes/$id', params: { id: lasagne } })

    expect(await findNotes()).toHaveValue('Needs more garlic')
    expect(screen.getByText(/Your notes couldn’t be saved/)).toBeInTheDocument()
  })
})
