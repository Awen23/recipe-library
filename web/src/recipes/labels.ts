import type { Interest, Sort, Verdict } from '../api/generated'

/** How each rating and sort is named on screen, in the order they're offered. */
export const interestLabels: Record<Interest, string> = {
  want_to_cook: 'Want to cook',
  curious: 'Curious',
  not_for_me: 'Not for me',
}

export const verdictLabels: Record<Verdict, string> = {
  regularly: 'Regularly',
  once_in_a_while: 'Once in a while',
  special_occasion: 'Special occasion',
  not_again: 'Not again',
}

export const sortLabels: Record<Sort, string> = {
  name: 'Name',
  interest: 'Interest',
  verdict: 'Verdict',
}

/** The keys of `labels`, typed, in the order written. */
export function levels<Level extends string>(
  labels: Record<Level, string>,
): Level[] {
  return Object.keys(labels) as Level[]
}
