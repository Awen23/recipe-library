import { useId } from 'react'

import styles from './Choices.module.css'

interface ManyProps<Level extends string> {
  legend: string
  labels: Record<Level, string>
  chosen: Level[]
  onChange: (chosen: Level[]) => void
}

/** Checkboxes shown as chips: any number of `labels` can be chosen. */
export function ChooseMany<Level extends string>({
  legend,
  labels,
  chosen,
  onChange,
}: ManyProps<Level>) {
  const entries = Object.entries(labels) as [Level, string][]
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      {entries.map(([level, label]) => (
        <label key={level} className={styles.chip}>
          <input
            type="checkbox"
            checked={chosen.includes(level)}
            onChange={(event) =>
              onChange(
                event.target.checked
                  ? entries
                      .map(([l]) => l)
                      .filter((l) => l === level || chosen.includes(l))
                  : chosen.filter((l) => l !== level),
              )
            }
          />
          {label}
        </label>
      ))}
    </fieldset>
  )
}

interface OneProps<Value> {
  legend: string
  options: { label: string; value: Value }[]
  chosen: Value
  onChange: (chosen: Value) => void
}

/** Radio buttons shown as chips: exactly one of `options` is chosen. */
export function ChooseOne<Value>({
  legend,
  options,
  chosen,
  onChange,
}: OneProps<Value>) {
  const name = useId()
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      {options.map((option) => (
        <label key={option.label} className={styles.chip}>
          <input
            type="radio"
            name={name}
            checked={option.value === chosen}
            onChange={() => onChange(option.value)}
          />
          {option.label}
        </label>
      ))}
    </fieldset>
  )
}
