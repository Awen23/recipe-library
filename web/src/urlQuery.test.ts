import { describe, expect, it } from 'vitest'

import { parseQuery, stringifyQuery } from './urlQuery'

describe('URL queries', () => {
  it('repeat the key for a list, as the API reads them', () => {
    const query = '?interest=curious&interest=want_to_cook&cooked=true'

    expect(parseQuery(query)).toEqual({
      interest: ['curious', 'want_to_cook'],
      cooked: 'true',
    })
    expect(
      stringifyQuery({ interest: ['curious', 'want_to_cook'], cooked: true }),
    ).toBe(query)
  })

  it('leave out what isn’t set', () => {
    expect(stringifyQuery({ search: undefined, interest: [] })).toBe('')
  })

  it('keep text that looks like a number as text', () => {
    expect(parseQuery('?search=123')).toEqual({ search: '123' })
  })
})
