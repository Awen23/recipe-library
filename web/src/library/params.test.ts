import { describe, expect, it } from 'vitest'

import { parseLibraryParams } from './params'

describe('the library’s URL', () => {
  it('is read from text, as the URL holds it', () => {
    expect(
      parseLibraryParams({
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
    const once = parseLibraryParams({
      interest: ['want_to_cook', 'curious'],
      rated: 'true',
      has_ingredients: 'false',
    })

    expect(parseLibraryParams({ ...once })).toEqual(once)
  })
})

describe('not rated yet', () => {
  it('drops the rating filters, which an unrated recipe can’t match', () => {
    expect(
      parseLibraryParams({
        rated: 'false',
        interest: 'curious',
        cooked: 'true',
      }),
    ).toMatchObject({ rated: false, interest: [], cooked: undefined })
  })
})
