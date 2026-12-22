import { Link, Outlet } from '@tanstack/react-router'
import { Fragment, useEffect, useRef, useState } from 'react'

import type { ShoppingItemResponse } from '../api/generated'
import { Header } from '../Header'
import library from '../library/Library.module.css'
import styles from './Shopping.module.css'
import {
  type ShoppingChange,
  useChangeShopping,
  useDoneShopping,
  useShopping,
} from './useShopping'

/** What to buy for the planned recipes: tap a row once it's bought. */
export function Shopping() {
  const list = useShopping()
  const change = useChangeShopping()
  const done = useDoneShopping()
  const [confirming, setConfirming] = useState(false)
  // A ticked row moves to another group, so focus goes to the row now where
  // it was, in the group it left.
  const main = useRef<HTMLElement>(null)
  const [refocus, setRefocus] = useState<{
    group: string
    index: number
    id: number
  }>()
  useEffect(() => {
    if (!refocus || !main.current) return
    const group = `[data-group="${refocus.group}"]`
    // Not until the row has left (the tick shows a moment after the tap).
    if (main.current.querySelector(`${group} > [data-id="${refocus.id}"]`))
      return
    const rows = main.current.querySelectorAll<HTMLElement>(
      `${group} > li > button:first-child`,
    )
    const next = rows[Math.min(refocus.index, rows.length - 1)]
    ;(next ?? main.current.querySelector<HTMLElement>('h1'))?.focus()
    setRefocus(undefined)
  }, [refocus, list.data])

  const items = list.data?.items ?? []
  const toBuy = items.filter((i) => !i.tick && !i.optional)
  const optional = items.filter((i) => !i.tick && i.optional)
  const got = items.filter((i) => i.tick)
  const recipes = list.data?.recipes ?? []
  const finish = () => {
    setConfirming(false)
    done.mutate()
  }
  const names = items.map((i) => i.name)
  const rows = (shown: ShoppingItemResponse[], group: string) => (
    <ul className={styles.list} data-group={group}>
      {shown.map((item, index) => (
        <Row
          key={item.ingredient_id}
          item={item}
          names={names}
          onChange={(c) => {
            if ('tick' in c)
              setRefocus({ group, index, id: item.ingredient_id })
            change.mutate(c)
          }}
        />
      ))}
    </ul>
  )

  return (
    <>
      <Header />
      <main className={`${library.page} ${styles.page}`} ref={main}>
        <div className={styles.top}>
          <h1 className={styles.heading} tabIndex={-1}>
            Shopping
          </h1>
          <Link to="/plan">Back to the plan</Link>
        </div>
        {list.isPending && <p className={styles.status}>Loading the list…</p>}
        {list.isError && (
          <p role="alert">The list couldn’t be loaded. Is the API running?</p>
        )}
        {(change.isError || done.isError) && (
          <p role="alert">A change to the list couldn’t be saved.</p>
        )}
        {list.data && recipes.length === 0 && (
          <p className={styles.status}>
            Nothing to shop for. Recipes you <Link to="/plan">plan</Link> show
            here until you’ve shopped for them.
          </p>
        )}
        {recipes.length > 0 && (
          <p className={styles.status}>
            For {recipes.map((r) => r.name).join(', ')}.
          </p>
        )}
        {list.data && list.data.without_ingredients.length > 0 && (
          <p className={styles.note}>
            No ingredients were found for{' '}
            {list.data.without_ingredients.map((recipe, index) => (
              <Fragment key={recipe.id}>
                {index > 0 && ', '}
                <Link
                  to="/shopping/recipes/$id"
                  params={{ id: recipe.id }}
                  resetScroll={false}
                >
                  {recipe.name}
                </Link>
              </Fragment>
            ))}
            : check{' '}
            {list.data.without_ingredients.length === 1
              ? 'its recipe'
              : 'their recipes'}
            .
          </p>
        )}
        {toBuy.length > 0 && rows(toBuy, 'to-buy')}
        {items.length > 0 && toBuy.length === 0 && (
          <p className={styles.status}>Everything’s ticked.</p>
        )}
        {optional.length > 0 && (
          <section
            className={styles.section}
            aria-labelledby="shopping-optional"
          >
            <h2 id="shopping-optional" className={styles.subheading}>
              Optional
            </h2>
            {rows(optional, 'optional')}
          </section>
        )}
        {got.length > 0 && (
          <details className={styles.section}>
            <summary className={styles.summary}>Ticked ({got.length})</summary>
            {rows(got, 'ticked')}
          </details>
        )}
        {recipes.length > 0 && (
          <div className={styles.done}>
            {confirming ? (
              <div role="group" aria-label="Done shopping?">
                <p>
                  {toBuy.length === 1
                    ? '1 thing isn’t ticked.'
                    : `${toBuy.length} things aren’t ticked.`}{' '}
                  Done shopping anyway?
                </p>
                {/* It replaces the button that had focus. */}
                <button type="button" autoFocus onClick={finish}>
                  Done anyway
                </button>{' '}
                <button type="button" onClick={() => setConfirming(false)}>
                  Keep shopping
                </button>
              </div>
            ) : (
              <button
                type="button"
                className={styles.primary}
                disabled={done.isPending}
                onClick={() =>
                  toBuy.length > 0 ? setConfirming(true) : finish()
                }
              >
                Done shopping
              </button>
            )}
          </div>
        )}
      </main>
      <Outlet />
    </>
  )
}

interface RowProps {
  item: ShoppingItemResponse
  /** Every name on the list, to pick one to put this with. */
  names: string[]
  onChange: (change: ShoppingChange) => void
}

/** One ingredient: tap it once bought, or say I have it. Its name can be
 * changed, which shows it with any ingredient already called that. */
function Row({ item, names, onChange }: RowProps) {
  const [renaming, setRenaming] = useState(false)
  const renameButton = useRef<HTMLButtonElement>(null)
  const close = () => {
    setRenaming(false)
    renameButton.current?.focus()
  }
  const [name, setName] = useState(item.name)
  const tick = (state: ShoppingItemResponse['tick']) =>
    onChange({ tick: item.ingredient_id, state })
  const uses = item.recipes
    .map((use) => (use.amount ? `${use.name}: ${use.amount}` : use.name))
    .join(' · ')

  return (
    <li className={styles.row} data-id={item.ingredient_id}>
      <button
        type="button"
        className={styles.item}
        aria-pressed={!!item.tick}
        // Read as one phrase; the recipes are read after it.
        aria-label={[item.name, item.amount, item.tick === 'have' && 'have it']
          .filter(Boolean)
          .join(', ')}
        aria-describedby={`uses-${item.ingredient_id}`}
        onClick={() => tick(item.tick ? null : 'bought')}
      >
        <span className={styles.check} aria-hidden>
          {item.tick ? '✓' : ''}
        </span>
        <span className={styles.what}>
          <span className={styles.name}>{item.name}</span>
          {item.amount && <span className={styles.amount}> {item.amount}</span>}
          {item.tick === 'have' && (
            <span className={styles.amount}> · have it</span>
          )}
          <span id={`uses-${item.ingredient_id}`} className={styles.uses}>
            {uses}
          </span>
        </span>
      </button>
      {!item.tick && (
        <button
          type="button"
          className={styles.small}
          aria-label={`Have it: ${item.name}`}
          onClick={() => tick('have')}
        >
          Have it
        </button>
      )}
      <button
        type="button"
        className={styles.small}
        ref={renameButton}
        aria-label={`Rename ${item.name}`}
        aria-expanded={renaming}
        onClick={() => {
          setName(item.name)
          setRenaming(!renaming)
        }}
      >
        ✎
      </button>
      {renaming && (
        <form
          className={styles.rename}
          onSubmit={(event) => {
            event.preventDefault()
            if (name.trim() && name.trim() !== item.name) {
              onChange({ rename: item.ingredient_id, name })
            }
            close()
          }}
        >
          <label>
            Show {item.name} as{' '}
            <input
              value={name}
              list={`names-${item.ingredient_id}`}
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
            />
          </label>{' '}
          <datalist id={`names-${item.ingredient_id}`}>
            {names
              .filter((n) => n !== item.name)
              .map((n) => (
                <option key={n} value={n} />
              ))}
          </datalist>
          <button type="submit">Save</button>
          <p className={styles.hint}>
            Pick a name already on the list to put the two together.
          </p>
          {item.merged.length > 0 && (
            <p className={styles.hint}>
              With {item.merged.join(', ')}.{' '}
              <button
                type="button"
                onClick={() => {
                  onChange({ unmerge: item.ingredient_id })
                  close()
                }}
              >
                Show apart
              </button>
            </p>
          )}
        </form>
      )}
    </li>
  )
}
