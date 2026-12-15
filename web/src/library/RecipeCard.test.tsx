import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { fakeRatings } from '../test/ratings'
import { card, renderApp } from '../test/render'
import { recipeNamed } from '../test/server'

describe('a recipe card', () => {
  it('shows its channel and video, and the video’s other recipes', async () => {
    renderApp()
    const lasagne = await card('Hearty vegan lasagne')

    expect(lasagne.getByText(/^Amanda Ducks · /)).toBeInTheDocument()
    expect(
      lasagne.getByText('One of 5 recipes in this video'),
    ).toBeInTheDocument()
  })

  it('links to YouTube from its thumbnail, until the video plays here', async () => {
    renderApp()
    const lasagne = await card('Hearty vegan lasagne')
    const youtube = /^YouTube: Watch from 14:17/

    expect(lasagne.getByRole('link', { name: youtube })).toBeInTheDocument()

    await userEvent.click(lasagne.getByRole('button', { name: /^Play / }))

    expect(lasagne.queryByRole('link', { name: youtube })).toBeNull()
  })

  it('says when a video is just this recipe, or has no ingredient list', async () => {
    renderApp()
    const sausage = await card('Spicy seitan sausage')

    expect(sausage.queryByText(/recipes in this video/)).not.toBeInTheDocument()
    expect(sausage.getByText('No ingredient list found')).toBeInTheDocument()
  })
})

// Not from the data: made-up verdicts and notes.
describe('notes on a recipe card', () => {
  const lasagne = recipeNamed('Hearty vegan lasagne').id

  it('come up once I say I’ve cooked it, and are saved', async () => {
    const sent = fakeRatings()
    renderApp()
    const lasagneCard = await card('Hearty vegan lasagne')
    expect(lasagneCard.queryByRole('textbox', { name: 'Notes' })).toBeNull()

    await userEvent.selectOptions(
      lasagneCard.getByRole('combobox', { name: /Verdict/ }),
      'Cooked: Again, with changes',
    )
    await userEvent.type(
      lasagneCard.getByRole('textbox', { name: 'Notes' }),
      'More garlic',
    )
    await userEvent.tab()

    await waitFor(() =>
      expect(sent).toEqual([
        { id: lasagne, verdict: 'with_changes' },
        { id: lasagne, notes: 'More garlic' },
      ]),
    )
  })

  it('show the notes already written', async () => {
    fakeRatings({ rated: [{ id: lasagne, notes: 'Too salty' }] })
    renderApp()
    const lasagneCard = await card('Hearty vegan lasagne')

    await userEvent.selectOptions(
      lasagneCard.getByRole('combobox', { name: /Verdict/ }),
      'Cooked: Regularly',
    )

    expect(lasagneCard.getByRole('textbox', { name: 'Notes' })).toHaveValue(
      'Too salty',
    )
  })

  it('show notes changed in the recipe’s details', async () => {
    fakeRatings()
    renderApp()
    const lasagneCard = await card('Hearty vegan lasagne')
    await userEvent.selectOptions(
      lasagneCard.getByRole('combobox', { name: /Verdict/ }),
      'Cooked: Regularly',
    )
    const onCard = lasagneCard.getByRole('textbox', { name: 'Notes' })
    await userEvent.type(onCard, 'More garlic')
    await userEvent.tab()
    await lasagneCard.findByText('Saved')

    await userEvent.click(
      lasagneCard.getByRole('link', { name: 'Hearty vegan lasagne' }),
    )
    const dialog = within(await screen.findByRole('dialog'))
    const inDetails = await dialog.findByRole('textbox', { name: 'Notes' })
    expect(inDetails).toHaveValue('More garlic')
    await userEvent.type(inDetails, ', less salt')
    await userEvent.keyboard('{Escape}')

    await waitFor(() => expect(onCard).toHaveValue('More garlic, less salt'))
  })

  it('aren’t shown on cards already cooked', async () => {
    fakeRatings({ rated: [{ id: lasagne, verdict: 'regularly' }] })
    renderApp()
    await card('Hearty vegan lasagne')

    expect(screen.queryByRole('textbox', { name: 'Notes' })).toBeNull()
  })
})
