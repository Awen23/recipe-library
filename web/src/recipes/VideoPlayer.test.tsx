import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'

import { card, renderApp } from '../test/render'
import { recipeNamed } from '../test/server'

describe('playing a video here', () => {
  it('plays from where the recipe starts, in place of its thumbnail', async () => {
    renderApp()
    const lasagne = await card('Hearty vegan lasagne')

    await userEvent.click(
      lasagne.getByRole('button', {
        name: 'Play Hearty vegan lasagne here, from 14:17',
      }),
    )

    const video = lasagne.getByTitle('Hearty vegan lasagne video')
    expect(video).toHaveAttribute(
      'src',
      'https://www.youtube-nocookie.com/embed/whr7iOKRXTA?autoplay=1&start=857',
    )
  })

  it('plays one video at a time', async () => {
    renderApp()
    const oats = await card('Overnight oats')
    const stew = await card('Peanut sweet potato stew')

    await userEvent.click(oats.getByRole('button', { name: /^Play / }))
    await userEvent.click(stew.getByRole('button', { name: /^Play / }))

    expect(stew.getByTitle('Peanut sweet potato stew video')).toBeVisible()
    expect(oats.queryByTitle('Overnight oats video')).not.toBeInTheDocument()
    expect(oats.getByRole('button', { name: /^Play / })).toBeVisible()
  })

  it('plays in a recipe’s details too', async () => {
    renderApp(`/recipes/${recipeNamed('Blueberry baked oatmeal').id}`)
    const dialog = within(await screen.findByRole('dialog'))

    await userEvent.click(
      await dialog.findByRole('button', {
        name: 'Play Blueberry baked oatmeal here',
      }),
    )

    expect(dialog.getByTitle('Blueberry baked oatmeal video')).toBeVisible()
  })

  it('isn’t offered when the creator won’t let other sites play it', async () => {
    renderApp()
    const sausage = await card('Spicy seitan sausage')

    expect(sausage.queryByRole('button', { name: /^Play / })).toBeNull()
    // Its details link to YouTube instead.
    await userEvent.click(
      sausage.getByRole('link', { name: 'Spicy seitan sausage' }),
    )
    expect(await screen.findByRole('link', { name: /^Watch/ })).toBeVisible()
  })
})
