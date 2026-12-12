import { describe, expect, it } from 'vitest'

import { parseLibrarySearch } from './search'

describe('the library’s URL', () => {
  it('is read from text, as the URL holds it', () => {
    expect(
      parseLibrarySearch({
        search: ' leek ',
        interest: 'curious',
        cooked: 'false',
        sort: 'verdict',
        descending: 'true',
      }),
    ).toMatchObject({
      search: 'leek',
      interest: ['curious'],
      cooked: false,
      sort: 'verdict',
      descending: true,
    })
  })

  it('reads the same again once read', () => {
    const once = parseLibrarySearch({
      interest: ['want_to_cook', 'curious'],
      include_not_for_me: 'true',
      has_ingredients: 'false',
    })

    expect(parseLibrarySearch({ ...once })).toEqual(once)
  })

  it('leaves out what it doesn’t know', () => {
    expect(
      parseLibrarySearch({ interest: '5_stars', cooked: 'maybe', page: '2' }),
    ).toEqual({})
  })
})
