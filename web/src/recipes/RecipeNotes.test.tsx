import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { fakeRatings } from '../test/ratings'
import { renderApp } from '../test/render'
import { recipeNamed } from '../test/server'

const patties = recipeNamed('Tofu burger patties').id
const enchiladas = recipeNamed('Tofu enchiladas').id
const lasagne = recipeNamed('Hearty vegan lasagne').id

// Not from the data: verdicts, so the notes box is shown.
const rated = [patties, enchiladas, lasagne].map((id) => ({
  id,
  verdict: 'with_changes' as const,
}))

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
    const sent = fakeRatings({ rated })
    const { notes } = await openNotes()
    await userEvent.type(notes, 'Too salty: halve the soy sauce')

    await userEvent.tab()

    expect(await screen.findByText('Saved')).toHaveRole('status')
    expect(sent).toEqual([
      { id: patties, notes: 'Too salty: halve the soy sauce' },
    ])
  })

  it('are saved when the recipe is closed with Escape', async () => {
    const sent = fakeRatings({ rated })
    const { notes } = await openNotes()
    await userEvent.type(notes, 'Bake, don’t fry')

    await userEvent.keyboard('{Escape}')
    await settle()

    expect(sent).toEqual([{ id: patties, notes: 'Bake, don’t fry' }])
  })

  it('are sent once when the box is left by closing the recipe', async () => {
    const sent = fakeRatings({ saveMs: 20, rated })
    const { notes } = await openNotes()
    await userEvent.type(notes, 'Bake, don’t fry')

    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await settle()

    expect(sent).toEqual([{ id: patties, notes: 'Bake, don’t fry' }])
  })

  it('aren’t sent when they haven’t changed', async () => {
    const sent = fakeRatings({ rated })
    const { notes } = await openNotes()
    await userEvent.click(notes)

    await userEvent.tab()
    await settle()

    expect(sent).toEqual([])
  })

  it('are saved in the order they were written', async () => {
    const sent = fakeRatings({ saveMs: 30, rated })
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
    fakeRatings({ fail: true, rated })
    const { notes } = await openNotes(enchiladas)
    await userEvent.type(notes, 'Needs more garlic')

    await userEvent.tab()

    expect(await screen.findByText(/Your notes couldn’t be saved/)).toHaveRole(
      'status',
    )
    expect(notes).toHaveValue('Needs more garlic')
  })

  it('that couldn’t be saved on closing are there when it’s opened again', async () => {
    fakeRatings({ fail: true, rated })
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

// Not from the data: made-up verdicts and notes.
describe('the notes box', () => {
  async function findVerdict() {
    return within(await screen.findByRole('dialog')).findByRole('combobox', {
      name: /Verdict/,
    })
  }

  async function openRecipe(id = patties) {
    renderApp(`/recipes/${id}`)
    return findVerdict()
  }

  it('is hidden until the recipe has been cooked', async () => {
    fakeRatings()
    await openRecipe()

    expect(screen.queryByRole('textbox', { name: 'Notes' })).toBeNull()
  })

  it('shows once a verdict is chosen', async () => {
    fakeRatings()
    const verdict = await openRecipe()

    await userEvent.selectOptions(verdict, 'Cooked: Not again')

    expect(await findNotes()).toBeInTheDocument()
  })

  it('stays when the verdict is cleared', async () => {
    fakeRatings()
    const verdict = await openRecipe()
    await userEvent.selectOptions(verdict, 'Cooked: Not again')
    const notes = await findNotes()

    await userEvent.selectOptions(verdict, 'Cooked it?')

    expect(notes).toBeInTheDocument()
  })

  it('shows notes that couldn’t be saved, even with no verdict', async () => {
    fakeRatings({ fail: true })
    // Its verdict can't be saved either, so it has none.
    const { id } = recipeNamed('Overnight oats')
    const { router } = renderApp(`/recipes/${id}`)
    const verdict = await findVerdict()
    await userEvent.selectOptions(verdict, 'Cooked: Not again')
    await userEvent.type(await findNotes(), 'Needs more cinnamon')
    await userEvent.keyboard('{Escape}')
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    await settle()

    await router.navigate({ to: '/recipes/$id', params: { id } })

    expect(await findVerdict()).toHaveValue('')
    expect(await findNotes()).toHaveValue('Needs more cinnamon')
  })

  it('shows notes already written, even with no verdict', async () => {
    fakeRatings({ rated: [{ id: patties, notes: 'Too salty' }] })
    await openRecipe()

    expect(await findNotes()).toHaveValue('Too salty')
  })
})
