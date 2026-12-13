import { useCallback, useId, useSyncExternalStore } from 'react'

// One video plays at a time: starting one stops the last.
let playing: string | null = null
const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

/** Whether this player is the one playing, and a way to make it so. */
export function usePlaying(): [boolean, () => void] {
  const id = useId()
  const isPlaying = useSyncExternalStore(subscribe, () => playing === id)
  const play = useCallback(() => {
    playing = id
    listeners.forEach((listener) => listener())
  }, [id])
  return [isPlaying, play]
}
