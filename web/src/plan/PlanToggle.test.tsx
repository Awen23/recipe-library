import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { fakePlan } from '../test/plan'
import { fakeRatings } from '../test/ratings'
import { card, renderApp } from '../test/render'
import { recipeNamed } from '../test/server'

const lasagne = recipeNamed('Hearty vegan lasagne').id
const oats = recipeNamed('Overnight oats').id

const planLink = (left: number) =>
  screen.findByRole('link', { name: new RegExp(`^Plan\\W*${left} to cook$`) })

describe('adding to the plan', () => {
  it('puts a recipe on it from its card, and takes it off', async () => {
    const sent = fakePlan([])
    renderApp()
    const lasagneCard = await card('Hearty vegan lasagne')

    await userEvent.click(
      lasagneCard.getByRole('button', { name: /^Add to plan/ }),
    )

    const onPlan = lasagneCard.getByRole('button', { name: /^✓ On the plan/ })
    expect(onPlan).toHaveAttribute('aria-pressed', 'true')
    expect(await planLink(1)).toBeInTheDocument()

    await userEvent.click(onPlan)

    expect(
      lasagneCard.getByRole('button', { name: /^Add to plan/ }),
    ).toBeInTheDocument()
    await waitFor(() =>
      expect(sent).toEqual([`add ${lasagne}`, `remove ${lasagne}`]),
    )
  })

  it('shows which recipes are on it already', async () => {
    fakePlan()
    renderApp()

    expect(
      (await card('Overnight oats')).getByRole('button', {
        name: /^✓ On the plan/,
      }),
    ).toBeInTheDocument()
    expect(
      (await card('Hearty vegan lasagne')).getByRole('button', {
        name: /^Add to plan/,
      }),
    ).toBeEnabled()
  })

  it('can be done from a recipe’s details', async () => {
    const sent = fakePlan([])
    renderApp(`/recipes/${lasagne}`)

    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Add to plan: Hearty vegan lasagne',
      }),
    )

    await waitFor(() => expect(sent).toEqual([`add ${lasagne}`]))
  })

  it('adds every starred recipe from the Starred view', async () => {
    fakeRatings({
      rated: [
        { id: lasagne, starred: true },
        { id: oats, starred: true },
      ],
    })
    const sent = fakePlan([])
    renderApp('/?starred=true')

    await userEvent.click(
      await screen.findByRole('button', { name: 'Add 2 to plan' }),
    )

    expect(await planLink(2)).toBeInTheDocument()
    expect(
      screen.queryByRole('button', { name: /^Add \d+ to plan/ }),
    ).toBeNull()
    await waitFor(() =>
      expect([...sent].sort()).toEqual(
        [`add ${lasagne}`, `add ${oats}`].sort(),
      ),
    )
  })

  it('counts a recipe given a verdict in the library as cooked', async () => {
    fakeRatings()
    fakePlan()
    renderApp()
    expect(await planLink(2)).toBeInTheDocument()

    await userEvent.selectOptions(
      (await card('Raspberry oat bars')).getByRole('combobox', {
        name: /Verdict/,
      }),
      'Cooked: Regularly',
    )

    expect(await planLink(1)).toBeInTheDocument()
  })
})
