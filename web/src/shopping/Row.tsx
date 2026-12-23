import { Link } from '@tanstack/react-router'
import { Fragment, useRef, useState } from 'react'

import type { ShoppingItemResponse } from '../api/generated'
import { namesOf, type ShoppingRow } from './rows'
import styles from './Shopping.module.css'
import type { ShoppingChange } from './useShopping'

interface RowProps {
  row: ShoppingRow
  /** Whether to say which recipes it's for. */
  showRecipes: boolean
  onTick: () => void
}

/** One thing to buy: the whole row ticks it. */
export function Row({ row, showRecipes, onTick }: RowProps) {
  const from = showRecipes
    ? row.recipes
        .map((use) => recipeText(use, row.recipes.length > 1))
        .join(' · ')
    : ''
  return (
    <li className={styles.row} data-key={row.key}>
      <button
        type="button"
        className={styles.item}
        aria-pressed={row.ticked}
        // Read as one phrase; where it's from is read after it.
        aria-label={[row.name, row.amount].filter(Boolean).join(', ')}
        aria-describedby={from ? `from-${row.key}` : undefined}
        onClick={onTick}
      >
        <span className={styles.check} aria-hidden>
          {row.ticked ? '✓' : ''}
        </span>
        <span className={styles.what}>
          <Name row={row} />
          {from && (
            <span id={`from-${row.key}`} className={styles.from}>
              {from}
            </span>
          )}
        </span>
      </button>
    </li>
  )
}

function recipeText(
  use: ShoppingRow['recipes'][number],
  withAmount: boolean,
): string {
  return withAmount && use.amount ? `${use.name}: ${use.amount}` : use.name
}

function Name({ row }: { row: ShoppingRow }) {
  return (
    <>
      <span className={styles.name}>{row.name}</span>
      {row.amount && <span className={styles.amount}> {row.amount}</span>}
    </>
  )
}

interface EditRowProps {
  row: ShoppingRow
  /** Every ingredient on the list, to pick one to put this with. */
  names: string[]
  onChange: (change: ShoppingChange) => void
}

/** A row while editing: rename an ingredient, open the recipes it's for, or
 * remove what I added. */
export function EditRow({ row, names, onChange }: EditRowProps) {
  const [renaming, setRenaming] = useState(false)
  const renameButton = useRef<HTMLButtonElement>(null)
  const { ingredient, remove } = row
  return (
    <li className={styles.row} data-key={row.key}>
      <div className={styles.editing}>
        <Name row={row} />
        <span className={styles.from}>
          {row.recipes.map((use, index) => (
            <Fragment key={use.recipe_id}>
              {index > 0 && ' · '}
              <Link
                to="/shopping/recipes/$id"
                params={{ id: use.recipe_id }}
                resetScroll={false}
              >
                {recipeText(use, row.recipes.length > 1)}
              </Link>
            </Fragment>
          ))}
        </span>
      </div>
      {ingredient && (
        <button
          type="button"
          className={styles.small}
          ref={renameButton}
          aria-label={`${renaming ? 'Cancel renaming' : 'Rename'} ${row.name}`}
          data-names={JSON.stringify(namesOf(ingredient))}
          aria-expanded={renaming}
          onClick={() => setRenaming(!renaming)}
        >
          {renaming ? 'Cancel' : 'Rename'}
        </button>
      )}
      {remove && (
        <button
          type="button"
          className={styles.small}
          aria-label={`Remove ${row.name}`}
          onClick={() => onChange(remove)}
        >
          Remove
        </button>
      )}
      {ingredient && renaming && (
        <RenameForm
          item={ingredient}
          names={names}
          onChange={onChange}
          onClose={() => {
            setRenaming(false)
            renameButton.current?.focus()
          }}
        />
      )}
    </li>
  )
}

interface RenameFormProps {
  item: ShoppingItemResponse
  names: string[]
  onChange: (change: ShoppingChange) => void
  onClose: () => void
}

/** Show an ingredient under another name, which puts it with any already
 * called that, or undo it. */
function RenameForm({ item, names, onChange, onClose }: RenameFormProps) {
  const [name, setName] = useState(item.name)
  const listId = `names-${item.ingredient_id}`
  return (
    <form
      className={styles.rename}
      onSubmit={(event) => {
        event.preventDefault()
        const typed = name.trim()
        if (typed && typed !== item.name)
          onChange({ rename: item.ingredient_id, name: typed })
        onClose()
      }}
    >
      <label>
        Show {item.name} as{' '}
        <input
          type="text"
          autoFocus
          onFocus={(event) => event.target.select()}
          value={name}
          list={listId}
          maxLength={100}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Escape') onClose()
          }}
        />
      </label>{' '}
      <datalist id={listId}>
        {names
          .filter((n) => n !== item.name)
          .map((n) => (
            <option key={n} value={n} />
          ))}
      </datalist>
      <button type="submit">Save</button>
      <p className={styles.hint}>
        This changes it for every recipe. A name already on the list puts the
        two together.
      </p>
      {item.merged.length > 0 && (
        <p className={styles.hint}>
          Renamed from {item.merged.join(', ')}.{' '}
          <button
            type="button"
            onClick={() => {
              onClose()
              onChange({ unmerge: item.ingredient_id })
            }}
          >
            Undo
          </button>
        </p>
      )}
    </form>
  )
}
