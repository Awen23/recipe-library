import type { Interest, Verdict } from '../api/generated'

/** How each rating is named on screen. */
export const interestLabels: Record<Interest, string> = {
  want_to_cook: 'Want to cook',
  curious: 'Curious',
  not_for_me: 'Not for me',
}

export const verdictLabels: Record<Verdict, string> = {
  regularly: 'Regularly',
  once_in_a_while: 'Once in a while',
  special_occasion: 'Special occasion',
  with_changes: 'Again, with changes',
  not_again: 'Not again',
}
