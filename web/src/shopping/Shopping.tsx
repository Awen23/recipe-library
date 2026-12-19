import { Link } from '@tanstack/react-router'
import { useState } from 'react'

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

  const items = list.data?.items ?? []
  const toBuy = items.filter((i) => !i.tick && !i.optional)
  const optional = items.filter((i) => !i.tick && i.optional)
  const got = items.filter((i) => i.tick)
  const recipes = list.data?.recipes ?? []
  const finish = () => {
    setConfirming(false)
    done.mutate()
  }
  const rows = (shown: ShoppingItemResponse[]) => (
    <ul className={styles.list}>
      {shown.map((item) => (
        <Row key={item.ingredient_id} item={item} onChange={change.mutate} />
      ))}
    </ul>
  )

  return (
    <>
      <Header />
      <main className={`${library.page} ${styles.page}`}>
        <div className={styles.top}>
          <h1 className={styles.heading}>Shopping</h1>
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
            {list.data.without_ingredients.map((r) => r.name).join(', ')}: check
            its recipe.
          </p>
        )}
        {toBuy.length > 0 && rows(toBuy)}
        {list.data && recipes.length > 0 && toBuy.length === 0 && (
          <p className={styles.status}>Everything’s ticked.</p>
        )}
        {optional.length > 0 && (
          <section className={styles.section} aria-labelledby="optional">
            <h2 id="optional" className={styles.subheading}>
              Optional
            </h2>
            {rows(optional)}
          </section>
        )}
        {got.length > 0 && (
          <details className={styles.section}>
            <summary className={styles.summary}>Ticked ({got.length})</summary>
            {rows(got)}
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
                <button type="button" onClick={finish}>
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
    </>
  )
}

interface RowProps {
  item: ShoppingItemResponse
  onChange: (change: ShoppingChange) => void
}

/** One ingredient: tap it once bought, or say I have it. Its name can be
 * changed, which shows it with any ingredient already called that. */
function Row({ item, onChange }: RowProps) {
  const [renaming, setRenaming] = useState(false)
  const [name, setName] = useState(item.name)
  const tick = (state: ShoppingItemResponse['tick']) =>
    onChange({ tick: item.ingredient_id, state })
  const uses = item.recipes
    .map((use) => (use.amount ? `${use.name}: ${use.amount}` : use.name))
    .join(' · ')

  return (
    <li className={styles.row}>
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
            setRenaming(false)
          }}
        >
          <label>
            Show {item.name} as{' '}
            <input
              value={name}
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
            />
          </label>{' '}
          <button type="submit">Save</button>
          <p className={styles.hint}>
            A name already on the list puts the two together.
          </p>
          {item.merged.length > 0 && (
            <p className={styles.hint}>
              With {item.merged.join(', ')}.{' '}
              <button
                type="button"
                onClick={() => {
                  onChange({ unmerge: item.ingredient_id })
                  setRenaming(false)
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
