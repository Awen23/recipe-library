import { useId } from 'react'

import styles from './Choices.module.css'
import type { Option } from './options'

interface Props<Value> {
  legend: string
  options: Option<Value>[]
}

/** Checkboxes shown as chips: any number of `options` can be chosen. */
export function ChooseMany<Value>({
  legend,
  options,
  chosen,
  onChange,
}: Props<Value> & { chosen: Value[]; onChange: (chosen: Value[]) => void }) {
  return (
    <Chips legend={legend}>
      {options.map(({ value, label }) => (
        <Chip key={label} label={label} chosen={chosen.includes(value)}>
          <input
            type="checkbox"
            className="visually-hidden"
            checked={chosen.includes(value)}
            onChange={(event) =>
              // Kept in the options' order, whatever order they're ticked in.
              onChange(
                options
                  .map((option) => option.value)
                  .filter((v) =>
                    v === value ? event.target.checked : chosen.includes(v),
                  ),
              )
            }
          />
        </Chip>
      ))}
    </Chips>
  )
}

/** Radio buttons shown as chips: exactly one of `options` is chosen. */
export function ChooseOne<Value>({
  legend,
  options,
  chosen,
  onChange,
}: Props<Value> & { chosen: Value; onChange: (chosen: Value) => void }) {
  const name = useId()
  return (
    <Chips legend={legend}>
      {options.map(({ value, label }) => (
        <Chip key={label} label={label} chosen={value === chosen}>
          <input
            type="radio"
            className="visually-hidden"
            name={name}
            checked={value === chosen}
            onChange={() => onChange(value)}
          />
        </Chip>
      ))}
    </Chips>
  )
}

function Chips({
  legend,
  children,
}: {
  legend: string
  children: React.ReactNode
}) {
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      {children}
    </fieldset>
  )
}

function Chip({
  label,
  chosen,
  children,
}: {
  label: string
  chosen: boolean
  children: React.ReactNode
}) {
  return (
    <label className={styles.chip} data-chosen={chosen}>
      {children}
      {label}
    </label>
  )
}
