import { useSyncExternalStore } from 'react'

const QUERY = '(prefers-reduced-motion: reduce)'

/** Whether the user asked for less motion, so charts don't animate. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribe, () => matches())
}

function matches(): boolean {
  // jsdom has no matchMedia.
  return window.matchMedia?.(QUERY).matches ?? false
}

function subscribe(onChange: () => void) {
  const media = window.matchMedia?.(QUERY)
  media?.addEventListener('change', onChange)
  return () => media?.removeEventListener('change', onChange)
}
