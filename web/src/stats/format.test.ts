import { expect, test } from 'vitest'

import { percent, savedAgo } from './format'

test('a share rounds, but never to none or all unless it is', () => {
  expect(percent(1, 8)).toBe('13%')
  expect(percent(1, 300)).toBe('1%')
  expect(percent(199, 200)).toBe('99%')
  expect(percent(0, 5)).toBe('0%')
  expect(percent(5, 5)).toBe('100%')
  expect(percent(0, 0)).toBe('0%')
})

test('how long ago a recipe was saved', () => {
  const now = Date.parse('2026-12-14T12:00:00Z')
  expect(savedAgo('2026-12-14T09:00:00', now)).toBe('today')
  expect(savedAgo('2026-12-01T12:00:00', now)).toBe('13 days ago')
  expect(savedAgo('2025-04-18T20:50:08', now)).toBe('19 months ago')
  expect(savedAgo('2023-12-01T12:00:00', now)).toBe('3 years ago')
})
