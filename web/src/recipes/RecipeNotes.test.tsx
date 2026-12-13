import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { fakeRatings } from '../test/ratings'
import { renderApp } from '../test/render'
import { recipeNamed } from '../test/server'

const patties = recipeNamed('Tofu burger patties').id

async function openNotes() {
  renderApp(`/recipes/${patties}`)
  const dialog = within(await screen.findByRole('dialog'))
  return dialog.findByRole('textbox', { name: 'Notes' })
}

// Not from the data: made-up notes.
describe('a recipe’s notes', () => {
  it('are saved on leaving the box', async () => {
    const sent = fakeRatings()
    await userEvent.type(await openNotes(), 'Too salty: halve the soy sauce')

    await userEvent.tab()

    expect(await screen.findByText('Saved')).toHaveRole('status')
    expect(sent).toEqual([
      { id: patties, notes: 'Too salty: halve the soy sauce' },
    ])
  })

  it('are saved when the recipe is closed with Escape', async () => {
    const sent = fakeRatings()
    await userEvent.type(await openNotes(), 'Bake, don’t fry')

    await userEvent.keyboard('{Escape}')

    await waitFor(() =>
      expect(sent).toEqual([{ id: patties, notes: 'Bake, don’t fry' }]),
    )
  })

  it('aren’t sent when they haven’t changed', async () => {
    const sent = fakeRatings()
    await userEvent.click(await openNotes())

    await userEvent.tab()

    expect(sent).toEqual([])
  })

  it('say when they couldn’t be saved, and keep what was typed', async () => {
    fakeRatings({ fail: true })
    const notes = await openNotes()
    await userEvent.type(notes, 'Needs more garlic')

    await userEvent.tab()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Your notes couldn’t be saved.',
    )
    expect(notes).toHaveValue('Needs more garlic')
  })
})
