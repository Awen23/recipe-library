import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { renderWithQueries } from '../test/render'
import { recipes } from '../test/server'
import { RecipeCard } from './RecipeCard'

function recipe(name: string) {
  const found = recipes.find((r) => r.name === name)
  if (!found) throw new Error(`No fixture recipe is called ${name}`)
  return found
}

function watchLink() {
  return screen.getByRole('link', { name: /on YouTube/ })
}

describe('a recipe card', () => {
  it('links to where the recipe starts in its video', () => {
    renderWithQueries(<RecipeCard recipe={recipe('Hearty vegan lasagne')} />)

    expect(watchLink()).toHaveTextContent('Watch from 14:17')
    expect(watchLink()).toHaveAttribute(
      'href',
      'https://youtu.be/whr7iOKRXTA?t=857',
    )
  })

  it('shows its channel and video, and the video’s other recipes', () => {
    renderWithQueries(<RecipeCard recipe={recipe('Hearty vegan lasagne')} />)

    expect(screen.getByText(/^Amanda Ducks · /)).toBeInTheDocument()
    expect(
      screen.getByText('One of 5 recipes in this video'),
    ).toBeInTheDocument()
  })

  it('links to the start of a video that is just this recipe', () => {
    renderWithQueries(<RecipeCard recipe={recipe('Blueberry baked oatmeal')} />)

    expect(watchLink()).toHaveTextContent(/^Watch /)
    expect(screen.queryByText(/recipes in this video/)).not.toBeInTheDocument()
  })

  it('says when a shared video doesn’t mark where the recipe starts', () => {
    // Not from the data: every shared video in the fixtures marks its starts.
    renderWithQueries(
      <RecipeCard
        recipe={{ ...recipe('Hearty vegan lasagne'), start_seconds: null }}
      />,
    )

    expect(watchLink()).toHaveTextContent('Watch (start not marked)')
    expect(watchLink()).toHaveAttribute('href', 'https://youtu.be/whr7iOKRXTA')
  })
})
