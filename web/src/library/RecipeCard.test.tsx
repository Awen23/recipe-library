import { describe, expect, it } from 'vitest'

import { card, renderApp } from '../test/render'

describe('a recipe card', () => {
  it('shows its channel and video, and the video’s other recipes', async () => {
    renderApp()
    const lasagne = await card('Hearty vegan lasagne')

    expect(lasagne.getByText(/^Amanda Ducks · /)).toBeInTheDocument()
    expect(
      lasagne.getByText('One of 5 recipes in this video'),
    ).toBeInTheDocument()
  })

  it('says when a video is just this recipe, or has no ingredient list', async () => {
    renderApp()
    const sausage = await card('Spicy seitan sausage')

    expect(sausage.queryByText(/recipes in this video/)).not.toBeInTheDocument()
    expect(sausage.getByText('No ingredient list found')).toBeInTheDocument()
  })
})
