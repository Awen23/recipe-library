import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { fakePlan } from '../test/plan'
import { fakeRatings } from '../test/ratings'
import { card, renderApp } from '../test/render'
import { recipeNamed } from '../test/server'

const oats = recipeNamed('Overnight oats').id
const bars = recipeNamed('Raspberry oat bars').id

/** The names of the cards in the section headed `heading`. */
function namesUnder(heading: RegExp) {
  const section = screen.getByRole('region', { name: heading })
  return within(section)
    .getAllByRole('heading', { level: 2 })
    .slice(1)
    .map((h) => h.textContent)
}

describe('the plan', () => {
  it('is in the header, with how many are left to cook', async () => {
    fakePlan()
    renderApp()

    expect(
      await screen.findByRole('link', { name: /^Plan\W*2 to cook$/ }),
    ).toBeInTheDocument()
  })

  it('shows what’s left to cook, then what’s cooked', async () => {
    fakePlan()
    renderApp('/plan')
    await card('Tofu enchiladas')

    expect(namesUnder(/To cook/)).toEqual([
      'Overnight oats',
      'Raspberry oat bars',
    ])
    expect(namesUnder(/Cooked/)).toEqual(['Tofu enchiladas'])
  })

  it('says how to add recipes when nothing’s planned', async () => {
    fakePlan([])
    renderApp('/plan')

    expect(await screen.findByText(/Nothing’s planned yet/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Plan' })).toBeInTheDocument()
  })

  it('marks a recipe cooked when it’s given a verdict, with its notes', async () => {
    const rated = fakeRatings()
    fakePlan()
    renderApp('/plan')
    const barsCard = await card('Raspberry oat bars')

    await userEvent.selectOptions(
      barsCard.getByRole('combobox', { name: /Verdict/ }),
      'Cooked: Regularly',
    )

    await waitFor(() =>
      expect(namesUnder(/Cooked/)).toContain('Raspberry oat bars'),
    )
    expect(
      (await card('Raspberry oat bars')).getByRole('textbox', {
        name: 'Notes',
      }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('link', { name: /^Plan\W*1 to cook$/ }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(rated).toEqual([{ id: bars, verdict: 'regularly' }]),
    )
  })

  it('marks a recipe with a verdict “Cooked again”, and back', async () => {
    const sent = fakePlan()
    renderApp('/plan')
    const oatsCard = await card('Overnight oats')
    expect(
      (await card('Raspberry oat bars')).queryByRole('button', {
        name: /Cooked/,
      }),
    ).toBeNull()

    await userEvent.click(
      oatsCard.getByRole('button', { name: 'Cooked again' }),
    )

    expect(namesUnder(/Cooked/)).toContain('Overnight oats')
    const cooked = (await card('Overnight oats')).getByRole('button', {
      name: '✓ Cooked',
    })
    expect(cooked).toHaveAttribute('aria-pressed', 'true')

    await userEvent.click(cooked)

    expect(namesUnder(/To cook/)).toContain('Overnight oats')
    await waitFor(() =>
      expect(sent).toEqual([`cook ${oats}`, `uncook ${oats}`]),
    )
  })

  it('clears the cooked ones', async () => {
    const sent = fakePlan()
    renderApp('/plan')
    await card('Tofu enchiladas')

    await userEvent.click(screen.getByRole('button', { name: 'Clear cooked' }))

    expect(screen.queryByRole('region', { name: /Cooked/ })).toBeNull()
    expect(namesUnder(/To cook/)).toHaveLength(2)
    await waitFor(() => expect(sent).toEqual(['clear cooked']))
  })
})
