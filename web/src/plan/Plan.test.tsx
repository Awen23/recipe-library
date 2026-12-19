import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { fakePlan } from '../test/plan'
import { fakeRatings } from '../test/ratings'
import { card, renderApp } from '../test/render'
import { plan, recipeNamed, server } from '../test/server'

const oats = recipeNamed('Overnight oats').id
const bars = recipeNamed('Raspberry oat bars').id

/** The names of the cards in the section headed `heading`. */
function namesUnder(heading: string) {
  const section = screen.getByRole('region', { name: heading })
  return within(section)
    .getAllByRole('heading', { level: 3 })
    .map((h) => h.textContent)
}

const planLink = (left: number) =>
  screen.findByRole('link', { name: new RegExp(`^Plan\\W*${left} to cook$`) })

const cookedAgain = (name: string) =>
  card(name).then((c) =>
    c.getByRole('button', { name: `Cooked again: ${name}` }),
  )

describe('the plan', () => {
  it('opens a recipe over itself, not the library, and closes back to it', async () => {
    fakePlan()
    renderApp('/plan')
    const oatsCard = await card('Overnight oats')

    await userEvent.click(
      oatsCard.getByRole('link', { name: 'Overnight oats' }),
    )

    expect(
      await screen.findByRole('dialog', { name: 'Overnight oats' }),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('heading', { level: 1, name: 'Plan' }),
    ).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Library' })).toBeNull()

    await userEvent.click(screen.getByRole('button', { name: 'Close' }))

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect(
      screen.getByRole('heading', { level: 1, name: 'Plan' }),
    ).toBeInTheDocument()
  })

  it('keeps a recipe open when it’s the last one taken off', async () => {
    const [first] = plan
    fakePlan([first])
    renderApp('/plan')

    await userEvent.click(
      (await card(first.name)).getByRole('link', { name: first.name }),
    )
    const dialog = within(
      await screen.findByRole('dialog', { name: first.name }),
    )
    await userEvent.click(
      dialog.getByRole('button', { name: /^On the plan: .*Take it off$/ }),
    )

    expect(
      await dialog.findByRole('button', { name: `Add to plan: ${first.name}` }),
    ).toBeInTheDocument()
    expect(screen.getByRole('dialog', { name: first.name })).toBeInTheDocument()
  })

  it('is in the header, with how many are left to cook', async () => {
    fakePlan()
    renderApp()

    expect(await planLink(2)).toBeInTheDocument()
  })

  it('shows what’s left to cook, then what’s cooked', async () => {
    fakePlan()
    renderApp('/plan')
    await card('Tofu enchiladas')

    expect(namesUnder('To cook')).toEqual([
      'Overnight oats',
      'Raspberry oat bars',
    ])
    expect(namesUnder('Cooked')).toEqual(['Tofu enchiladas'])
  })

  it('says how to add recipes when nothing’s planned', async () => {
    fakePlan([])
    renderApp('/plan')

    expect(await screen.findByText(/Nothing’s planned yet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear cooked' })).toBeNull()
  })

  it('marks a recipe cooked when it’s given a verdict, keeping it in place', async () => {
    const rated = fakeRatings()
    fakePlan()
    renderApp('/plan')
    const barsCard = await card('Raspberry oat bars')
    const verdict = barsCard.getByRole('combobox', { name: /Verdict/ })

    await userEvent.selectOptions(verdict, 'Cooked: Regularly')

    expect(await planLink(1)).toBeInTheDocument()
    expect(await cookedAgain('Raspberry oat bars')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(namesUnder('To cook')).toContain('Raspberry oat bars')
    expect(verdict).toHaveFocus()
    expect(barsCard.getByRole('textbox', { name: 'Notes' })).toBeInTheDocument()
    await waitFor(() =>
      expect(rated).toEqual([{ id: bars, verdict: 'regularly' }]),
    )
  })

  it('says when a verdict couldn’t be saved, and shows it uncooked again', async () => {
    fakeRatings({ fail: true })
    fakePlan()
    renderApp('/plan')
    const barsCard = await card('Raspberry oat bars')

    await userEvent.selectOptions(
      barsCard.getByRole('combobox', { name: /Verdict/ }),
      'Cooked: Regularly',
    )

    expect(
      await barsCard.findByText('That couldn’t be saved.'),
    ).toBeInTheDocument()
    expect(await planLink(2)).toBeInTheDocument()
  })

  it('marks a recipe with a verdict “Cooked again”, and back', async () => {
    const sent = fakePlan()
    renderApp('/plan')
    const oatsCard = await card('Overnight oats')
    expect(
      (await card('Raspberry oat bars')).queryByRole('button', {
        name: /Cooked again/,
      }),
    ).toBeNull()
    const again = await cookedAgain('Overnight oats')
    expect(again).toHaveAttribute('aria-pressed', 'false')

    await userEvent.click(again)

    expect(again).toHaveAttribute('aria-pressed', 'true')
    expect(again).toHaveFocus()
    expect(oatsCard.getByRole('textbox', { name: 'Notes' })).toBeInTheDocument()
    expect(await planLink(1)).toBeInTheDocument()

    await userEvent.click(again)

    expect(again).toHaveAttribute('aria-pressed', 'false')
    await waitFor(() =>
      expect(sent).toEqual([`cook ${oats}`, `uncook ${oats}`]),
    )
  })

  it('keeps a verdict’s cooking when the plan changes as it saves', async () => {
    // The verdict is saved after the plan's answer, which doesn't have it.
    fakeRatings({ saveMs: 800 })
    fakePlan()
    renderApp('/plan')
    const barsCard = await card('Raspberry oat bars')

    await userEvent.selectOptions(
      barsCard.getByRole('combobox', { name: /Verdict/ }),
      'Cooked: Regularly',
    )
    await userEvent.click(await cookedAgain('Overnight oats'))

    // The plan's answer comes first, then the verdict's.
    expect(await planLink(1)).toBeInTheDocument()
    expect(
      await screen.findByRole('link', { name: 'Plan' }, { timeout: 2000 }),
    ).toBeInTheDocument()
    expect(await cookedAgain('Raspberry oat bars')).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('says when taking a recipe off couldn’t be saved, until a change is', async () => {
    fakePlan()
    server.use(
      http.delete('/api/plan/recipes/:id', () =>
        HttpResponse.json({ detail: 'Down' }, { status: 500 }),
      ),
    )
    renderApp('/plan')

    await userEvent.click(
      await screen.findByRole('button', {
        name: /^On the plan: Overnight oats/,
      }),
    )

    expect(
      await screen.findByText('A change to the plan couldn’t be saved.'),
    ).toBeInTheDocument()
    expect(await card('Overnight oats')).toBeTruthy()

    await userEvent.click(await cookedAgain('Overnight oats'))

    await waitFor(() =>
      expect(
        screen.queryByText('A change to the plan couldn’t be saved.'),
      ).toBeNull(),
    )
  })

  it('clears the cooked ones', async () => {
    const sent = fakePlan()
    renderApp('/plan')
    await card('Tofu enchiladas')

    await userEvent.click(screen.getByRole('button', { name: 'Clear cooked' }))

    expect(screen.queryByRole('region', { name: 'Cooked' })).toBeNull()
    expect(namesUnder('To cook')).toHaveLength(2)
    await waitFor(() => expect(sent).toEqual(['clear cooked']))
  })
})
