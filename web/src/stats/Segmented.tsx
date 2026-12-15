import { useId } from 'react'

import type { Option } from '../library/options'
import styles from './Segmented.module.css'

interface Props<Value> {
  legend: string // for screen readers; the options say enough on screen
  options: Option<Value>[]
  chosen: Value
  onChange: (chosen: Value) => void
}

/** Radio buttons joined into one control, for switching a chart's view. */
export function Segmented<Value>({
  legend,
  options,
  chosen,
  onChange,
}: Props<Value>) {
  const name = useId()
  return (
    <fieldset className={styles.segmented}>
      <legend className="visually-hidden">{legend}</legend>
      {options.map(({ value, label }) => (
        <label key={label} className={styles.option}>
          <input
            type="radio"
            className="visually-hidden"
            name={name}
            checked={value === chosen}
            onChange={() => onChange(value)}
          />
          {label}
        </label>
      ))}
    </fieldset>
  )
}
