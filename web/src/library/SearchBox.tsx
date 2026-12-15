import { useEffect, useState } from 'react'

import styles from './SearchBox.module.css'

const PAUSE_MS = 250

interface Props {
  value: string
  onSearch: (value: string) => void
  className?: string
  label?: string
}

/** A search field that searches once typing pauses, not on every key. */
export function SearchBox({
  value,
  onSearch,
  className,
  label = 'Search recipes',
}: Props) {
  const [text, setText] = useState(value)
  const [lastValue, setLastValue] = useState(value)

  // Follow the URL when it changes from elsewhere, such as a link, but not when
  // it's this search arriving: that would drop a space being typed.
  if (value !== lastValue) {
    setLastValue(value)
    if (value !== text.trim()) setText(value)
  }

  useEffect(() => {
    if (text.trim() === value) return
    const timer = setTimeout(() => onSearch(text.trim()), PAUSE_MS)
    return () => clearTimeout(timer)
  }, [text, value, onSearch])

  return (
    <input
      className={[styles.input, className].filter(Boolean).join(' ')}
      type="search"
      aria-label={label}
      placeholder="Search names and ingredients"
      value={text}
      onChange={(event) => setText(event.target.value)}
    />
  )
}
