import type { Interest, Verdict } from '../api/generated'

// Each level's colour, from the tokens in Stats.module.css.
export const INTEREST_COLORS: Record<Interest, string> = {
  want_to_cook: 'var(--chart-want)',
  curious: 'var(--chart-curious)',
  not_for_me: 'var(--chart-not-for-me)',
}

export const VERDICT_COLORS: Record<Verdict, string> = {
  regularly: 'var(--chart-regularly)',
  once_in_a_while: 'var(--chart-once)',
  special_occasion: 'var(--chart-special)',
  with_changes: 'var(--chart-with-changes)',
  not_again: 'var(--chart-not-again)',
}
