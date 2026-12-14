import { expect, test } from 'vitest'

import { percent } from './format'

test('a share rounds, but never to none or all unless it is', () => {
  expect(percent(1, 8)).toBe('13%')
  expect(percent(1, 300)).toBe('1%')
  expect(percent(199, 200)).toBe('99%')
  expect(percent(0, 5)).toBe('0%')
  expect(percent(5, 5)).toBe('100%')
  expect(percent(0, 0)).toBe('0%')
})
