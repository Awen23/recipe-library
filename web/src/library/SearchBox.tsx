import { useEffect, useState } from 'react'

import styles from './SearchBox.module.css'

interface Props {
  value: string
  onSearch: (value: string) => void
}

/** A search field that searches once typing pauses, not on every key. */
export function SearchBox({ value, onSearch }: Props) {
  const [text, setText] = useState(value)
  const [lastValue, setLastValue] = useState(value)

  // Follow the URL when it changes from outside, such as the back button, but
  // not when it's this search arriving: that would drop a space being typed.
  if (value !== lastValue) {
    setLastValue(value)
    if (value !== text.trim()) setText(value)
  }

  useEffect(() => {
    if (text.trim() === value) return
    const timer = setTimeout(() => onSearch(text.trim()), 250)
    return () => clearTimeout(timer)
  }, [text, value, onSearch])

  return (
    <input
      className={styles.input}
      type="search"
      aria-label="Search recipes"
      placeholder="Search names and ingredients"
      value={text}
      onChange={(event) => setText(event.target.value)}
    />
  )
}
