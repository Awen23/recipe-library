import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { http, HttpResponse } from 'msw'
import { describe, expect, it, vi } from 'vitest'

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

/** The menu on a planned recipe's card. */
const menu = (name: string) =>
  card(name).then((c) =>
    c.getByRole<HTMLSelectElement>('combobox', { name: `Cooked ${name}?` }),
  )

/** What a menu shows while closed, and what it offers. */
const shows = (select: HTMLSelectElement) => select.options[0].text
const offers = (select: HTMLSelectElement) =>
  [...select.options].slice(1).map((option) => option.text)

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
    const cooked = screen.getByText('Cooked (1)').closest('details')!
    expect(cooked).not.toHaveAttribute('open')
    expect(within(cooked).getByText('Tofu enchiladas')).toBeInTheDocument()
  })

  it('says how to add recipes when nothing’s planned', async () => {
    fakePlan([])
    renderApp('/plan')

    expect(await screen.findByText(/Nothing’s planned yet/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Clear cooked' })).toBeNull()
  })

  it('says which are shopped for only when some are and some aren’t', async () => {
    const [first, ...rest] = plan
    fakePlan([{ ...first, shopped_at: '2026-12-12T10:00:00' }, ...rest])
    renderApp('/plan')
    await card('Overnight oats')

    expect(namesUnder('Shopped for')).toEqual(['Overnight oats'])
    expect(namesUnder('Still to shop for')).toEqual(['Raspberry oat bars'])
    expect(screen.queryByRole('region', { name: 'To cook' })).toBeNull()
  })

  it('asks for a missing ingredient list, and says how it went last time', async () => {
    const [first] = plan
    fakePlan([{ ...first, has_ingredients: false, notes: 'Less sugar' }])
    renderApp('/plan')
    const oatsCard = await card('Overnight oats')

    expect(oatsCard.getByText(/^Last time/)).toHaveTextContent(
      'Last time you noted: “Less sugar”',
    )
    expect(oatsCard.getByRole('link', { name: 'Write one' })).toHaveAttribute(
      'href',
      `/plan/recipes/${oats}`,
    )
  })

  it('marks a recipe cooked when it’s given a verdict, keeping it in place', async () => {
    const rated = fakeRatings()
    fakePlan()
    renderApp('/plan')
    const barsCard = await card('Raspberry oat bars')
    const cook = await menu('Raspberry oat bars')
    expect(shows(cook)).toBe('Cooked it?')
    expect(offers(cook)).toEqual([
      'Regularly',
      'Once in a while',
      'Special occasion',
      'Again, with changes',
      'Not again',
      'Not making it: take it off',
    ])

    await userEvent.selectOptions(cook, 'Regularly')

    expect(await planLink(1)).toBeInTheDocument()
    expect(shows(cook)).toBe('✓ Regularly')
    expect(offers(cook)).not.toContain('Regularly')
    expect(namesUnder('To cook')).toContain('Raspberry oat bars')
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

    await userEvent.selectOptions(await menu('Raspberry oat bars'), 'Regularly')

    expect(
      await barsCard.findByText('That couldn’t be saved.'),
    ).toBeInTheDocument()
    expect(await planLink(2)).toBeInTheDocument()
  })

  it('offers the same as last time first, and undoes it', async () => {
    fakeRatings()
    const sent = fakePlan()
    renderApp('/plan')
    const cook = await menu('Overnight oats')
    expect(offers(cook)[0]).toBe('Same as last time: Regularly')

    await userEvent.selectOptions(cook, 'Not again')
    expect(await planLink(1)).toBeInTheDocument()
    expect(offers(cook)).not.toContain('Not making it: take it off')
    await userEvent.selectOptions(cook, 'Not cooked after all')

    expect(await planLink(2)).toBeInTheDocument()
    expect(shows(cook)).toBe('Cooked it?')
    expect(offers(cook)[0]).toBe('Same as last time: Regularly')
    expect(sent).toEqual([`uncook ${oats}`])
  })

  it('shows it uncooked even if I star it before that’s saved', async () => {
    fakeRatings({ saveMs: 100 })
    fakePlan()
    renderApp(`/plan/recipes/${recipeNamed('Tofu enchiladas').id}`)
    const dialog = within(await screen.findByRole('dialog'))
    const cook = await dialog.findByRole<HTMLSelectElement>('combobox')

    await userEvent.selectOptions(cook, 'Not cooked after all')
    await userEvent.click(dialog.getByRole('button', { name: /Star/ }))

    await waitFor(() => expect(shows(cook)).toBe('Cooked it?'))
  })

  it('doesn’t pick anything as arrow keys are pressed', async () => {
    fakePlan()
    const showPicker = vi.fn()
    HTMLSelectElement.prototype.showPicker = showPicker
    renderApp('/plan')
    const cook = await menu('Overnight oats')

    const allowed = fireEvent.keyDown(cook, { key: 'ArrowDown' })

    expect(allowed).toBe(false)
    expect(showPicker).toHaveBeenCalled()
  })

  it('plans a cooked recipe again, back among those to cook', async () => {
    const sent = fakePlan()
    renderApp('/plan')

    await userEvent.selectOptions(
      await menu('Tofu enchiladas'),
      'Plan it again',
    )

    expect(await planLink(3)).toBeInTheDocument()
    expect(namesUnder('To cook')).toContain('Tofu enchiladas')
    expect(screen.queryByText(/^Cooked \(/)).toBeNull()
    expect(await menu('Tofu enchiladas')).toHaveFocus()
    await waitFor(() =>
      expect(sent).toEqual([`add ${recipeNamed('Tofu enchiladas').id}`]),
    )
  })

  it('takes a recipe off, and puts it back where it was', async () => {
    const sent = fakePlan()
    renderApp('/plan')

    await userEvent.selectOptions(
      await menu('Overnight oats'),
      'Not making it: take it off',
    )
    const undo = await screen.findByRole('button', {
      name: 'Undo taking off Overnight oats',
    })
    expect(undo).toHaveFocus()
    expect(await planLink(1)).toBeInTheDocument()
    await userEvent.click(undo)

    expect(await menu('Overnight oats')).toHaveFocus()
    expect(namesUnder('To cook')).toEqual([
      'Overnight oats',
      'Raspberry oat bars',
    ])
    await waitFor(() =>
      expect(sent).toEqual([`remove ${oats}`, `restore ${oats}`]),
    )
  })

  it('keeps a verdict’s cooking when the plan changes as it saves', async () => {
    // The verdict is saved after the plan's answer, which doesn't have it.
    fakeRatings({ saveMs: 800 })
    fakePlan()
    renderApp('/plan')

    await userEvent.selectOptions(await menu('Raspberry oat bars'), 'Regularly')
    await userEvent.selectOptions(
      await menu('Overnight oats'),
      'Not making it: take it off',
    )

    // The plan's answer comes first, then the verdict's.
    expect(
      await screen.findByRole('link', { name: 'Plan' }, { timeout: 2000 }),
    ).toBeInTheDocument()
    expect(shows(await menu('Raspberry oat bars'))).toBe('✓ Regularly')
  })

  it('says when taking a recipe off couldn’t be saved, until a change is', async () => {
    fakePlan()
    server.use(
      http.delete('/api/plan/recipes/:id', () =>
        HttpResponse.json({ detail: 'Down' }, { status: 500 }),
      ),
    )
    renderApp('/plan')

    await userEvent.selectOptions(
      await menu('Overnight oats'),
      'Not making it: take it off',
    )

    expect(
      await screen.findByText('A change to the plan couldn’t be saved.'),
    ).toBeInTheDocument()
    expect(await card('Overnight oats')).toBeTruthy()

    await userEvent.selectOptions(
      await menu('Tofu enchiladas'),
      'Plan it again',
    )

    await waitFor(() =>
      expect(
        screen.queryByText('A change to the plan couldn’t be saved.'),
      ).toBeNull(),
    )
  })

  it('clears the cooked ones, and puts them back', async () => {
    const sent = fakePlan()
    renderApp('/plan')
    await card('Tofu enchiladas')

    await userEvent.click(screen.getByRole('button', { name: 'Clear cooked' }))

    await waitFor(() => expect(screen.queryByText(/^Cooked \(/)).toBeNull())
    expect(screen.queryByText('Tofu enchiladas is off the plan.')).toBeNull()
    expect(namesUnder('To cook')).toHaveLength(2)
    await waitFor(() => expect(sent).toEqual(['clear cooked']))

    expect(screen.getByText('Cleared 1 cooked recipe.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Undo/ }))

    expect(await screen.findByText('Cooked (1)')).toBeInTheDocument()
    expect(screen.queryByText(/^Cleared/)).toBeNull()
    await waitFor(() => expect(sent).toHaveLength(2))
  })
})
