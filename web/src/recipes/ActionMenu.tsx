import type { KeyboardEvent } from 'react'

import styles from './ActionMenu.module.css'

/** One thing a menu can do. */
export interface Action {
  label: string
  run: () => void
}

interface Props {
  /** What it's for, read before what it shows. */
  label: string
  /** What it shows while closed. */
  text: string
  /** Whether that's something I've chosen, not a prompt. */
  chosen: boolean
  /** Its actions, in groups set apart, each with a heading if it needs one. */
  groups: { heading?: string; actions: Action[] }[]
  disabled?: boolean
}

/** A menu of actions: a native select, for the picker phones have for it, that
 * goes back to its own text once something's picked. */
export function ActionMenu({ label, text, chosen, groups, disabled }: Props) {
  const options = (actions: Action[]) =>
    actions.map((action) => (
      <option key={action.label} value={action.label}>
        {action.label}
      </option>
    ))
  return (
    <select
      className={styles.menu}
      aria-label={label}
      data-set={chosen}
      disabled={disabled}
      value=""
      onKeyDown={openInstead}
      onChange={(event) =>
        groups
          .flatMap((group) => group.actions)
          .find((action) => action.label === event.target.value)
          ?.run()
      }
    >
      <option value="" disabled hidden>
        {text}
      </option>
      {groups.map((group, n) =>
        group.heading ? (
          <optgroup key={n} label={group.heading}>
            {options(group.actions)}
          </optgroup>
        ) : (
          [n > 0 && <hr key={`line-${n}`} />, options(group.actions)]
        ),
      )}
    </select>
  )
}

/** Windows picks as you press arrows or letters on a closed select, which would
 * do things unasked, so they open it. */
function openInstead(event: KeyboardEvent<HTMLSelectElement>) {
  const { key, ctrlKey, metaKey, altKey } = event
  const picks = /^(Arrow|Page|Home|End)/.test(key) || /^\S$/.test(key)
  const select = event.currentTarget
  if (!picks || ctrlKey || metaKey || altKey || !select.showPicker) return
  event.preventDefault()
  select.showPicker()
}
