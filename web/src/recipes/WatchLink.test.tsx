import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { recipeNamed as recipe } from '../test/server'
import { WatchLink } from './WatchLink'

function watchLink() {
  return screen.getByRole('link', { name: /on YouTube/ })
}

describe('a watch link', () => {
  it('goes to where the recipe starts in its video', () => {
    render(<WatchLink recipe={recipe('Hearty vegan lasagne')} />)

    expect(watchLink()).toHaveTextContent('Watch from 14:17')
    expect(watchLink()).toHaveAttribute(
      'href',
      'https://youtu.be/whr7iOKRXTA?t=857',
    )
  })

  it('can be short, for a thumbnail’s corner, saying the rest', () => {
    render(<WatchLink recipe={recipe('Hearty vegan lasagne')} short="timed" />)

    const link = screen.getByRole('link', {
      name: 'YouTube: Watch from 14:17, Hearty vegan lasagne (opens in a new tab)',
    })
    expect(link).toHaveAttribute('href', 'https://youtu.be/whr7iOKRXTA?t=857')
    expect(link).toHaveTextContent(/^YouTube 14:17 ↗/)
  })

  it('goes to the start of a video that is just this recipe', () => {
    render(<WatchLink recipe={recipe('Blueberry baked oatmeal')} />)

    expect(watchLink()).toHaveTextContent(/^Watch Blueberry baked oatmeal on/)
  })

  it('says when a shared video doesn’t mark where the recipe starts', () => {
    // Not from the data: every shared video in the fixtures marks its starts.
    render(
      <WatchLink
        recipe={{ ...recipe('Hearty vegan lasagne'), start_seconds: null }}
      />,
    )

    expect(watchLink()).toHaveTextContent('Watch (start not marked)')
    expect(watchLink()).toHaveAttribute('href', 'https://youtu.be/whr7iOKRXTA')
  })
})
