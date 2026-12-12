import { describe, expect, it } from 'vitest'

import { formatTime, watchUrl } from './youtube'

describe('watchUrl', () => {
  it('starts where the recipe starts', () => {
    expect(watchUrl('whr7iOKRXTA', 857)).toBe(
      'https://youtu.be/whr7iOKRXTA?t=857',
    )
  })

  it('starts at the beginning when the start isn’t known', () => {
    expect(watchUrl('eG0tXlljTtI', null)).toBe('https://youtu.be/eG0tXlljTtI')
  })
})

describe('formatTime', () => {
  it.each([
    [54, '0:54'],
    [857, '14:17'],
    [3725, '1:02:05'],
  ])('shows %i seconds as %s', (seconds, shown) => {
    expect(formatTime(seconds)).toBe(shown)
  })
})
