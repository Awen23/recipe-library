import { Link, Outlet } from '@tanstack/react-router'
import { Fragment, useEffect, useRef, useState } from 'react'

import type { RecipeNameResponse } from '../api/generated'
import { Header } from '../Header'
import library from '../library/Library.module.css'
import { countToCook, usePlan } from '../plan/usePlan'
import { EditRow, Row } from './Row'
import { namesOf, rowsOf, type ShoppingRow } from './rows'
import styles from './Shopping.module.css'
import {
  type ShoppingChange,
  useChangeShopping,
  useDoneShopping,
  useShopping,
  useUndoShopping,
} from './useShopping'

/** How long a tapped row stays where it is once I stop tapping, so a mistake can
 * be tapped again and nothing slides under my finger. */
const HOLD_MS = 2000

/** What to buy, for the planned recipes and anything I add: tap a row when I
 * don't need to buy it. */
export function Shopping() {
  const list = useShopping()
  const toCook = usePlan(countToCook)
  const change = useChangeShopping()
  const done = useDoneShopping()
  const undo = useUndoShopping()
  // The hooks only say whether their latest change failed.
  const [failed, setFailed] = useState(false)
  const [editing, setEditing] = useState(false)
  const [doneAt, setDoneAt] = useState<string>()
  const main = useRef<HTMLElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  // The group each row just tapped was in, where it's held for now.
  const [held, setHeld] = useState<ReadonlyMap<string, string>>(new Map())
  const [refocus, setRefocus] = useState<Refocus>()
  useEffect(() => {
    if (held.size === 0) return
    const timer = setTimeout(() => {
      setRefocus(leaving(main.current))
      setHeld(new Map())
    }, HOLD_MS)
    return () => clearTimeout(timer)
  }, [held])
  useEffect(() => {
    if (!refocus || !main.current) return
    const target = refocusTarget(main.current, refocus)
    if (!target) return
    // Only a renamed row is scrolled to: I may be further on after a tick.
    target.focus({ preventScroll: !('renamed' in refocus) })
    setRefocus(undefined)
  }, [refocus, list.data])

  const rows = list.data ? rowsOf(list.data) : []
  const recipes = list.data?.recipes ?? []
  const unlisted = list.data?.without_ingredients ?? []
  const names = list.data?.items.map((item) => item.name) ?? []
  const inGroup = (group: ShoppingRow['group'] | 'ticked') =>
    rows.filter(
      (row) =>
        (held.get(row.key) ?? (row.ticked ? 'ticked' : row.group)) === group,
    )
  const toBuy = inGroup('to-buy')
  const kept = inGroup('kept')
  const optional = inGroup('optional')
  const ticked = inGroup('ticked')
  const left = rows.filter((row) => !row.ticked && row.group !== 'optional')

  const save = (c: ShoppingChange, onError?: () => void) => {
    setDoneAt(undefined) // moved on, so there's no undoing the last shop
    setFailed(false)
    change.mutateAsync(c).catch(() => {
      setFailed(true)
      onError?.()
    })
  }
  const showRows = (shown: ShoppingRow[], group: string) => (
    <ul className={styles.list} data-group={group}>
      {shown.map((row, index) =>
        editing ? (
          <EditRow
            key={row.key}
            row={row}
            names={names}
            onChange={(c) => {
              if ('removeOwn' in c) setRefocus({ group, index, key: row.key })
              if (row.ingredient && ('rename' in c || 'unmerge' in c))
                setRefocus({ renamed: namesOf(row.ingredient) })
              save(c)
            }}
          />
        ) : (
          <Row
            key={row.key}
            row={row}
            // With one to buy for, it would say the same on every row.
            showRecipes={recipes.length - unlisted.length > 1}
            onTick={() => {
              setHeld((were) => new Map(were).set(row.key, group))
              save(row.tick)
            }}
          />
        ),
      )}
    </ul>
  )

  return (
    <>
      <Header />
      <main className={`${library.page} ${styles.page}`} ref={main}>
        <div className={styles.top}>
          <h1 className={styles.heading} tabIndex={-1} ref={heading}>
            Shopping
          </h1>
          {editing ? (
            <button type="button" onClick={() => setEditing(false)}>
              Stop editing
            </button>
          ) : (
            rows.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setHeld(new Map())
                  setEditing(true)
                }}
              >
                Edit
              </button>
            )
          )}
        </div>
        {list.isPending && <p className={styles.status}>Loading the list…</p>}
        {list.isError && (
          <p role="alert">The list couldn’t be loaded. Is the API running?</p>
        )}
        {failed && <p role="alert">A change to the list couldn’t be saved.</p>}
        {doneAt && (
          <ShoppingDone
            undoing={undo.isPending}
            onUndo={() => {
              setFailed(false)
              undo.mutate(doneAt, {
                onError: () => setFailed(true),
                onSuccess: () => {
                  setDoneAt(undefined)
                  heading.current?.focus()
                },
              })
            }}
          />
        )}
        {list.data && !editing && (
          <AddItem
            rows={rows}
            onAdd={(name, onError) => save({ add: name }, onError)}
          />
        )}
        {unlisted.length > 0 && <WithoutIngredients recipes={unlisted} />}
        {list.data && rows.length === 0 && recipes.length === 0 && (
          <p className={styles.status}>
            Nothing to buy.
            {toCook.data === 0 && (
              <>
                {' '}
                Recipes you <Link to="/plan">plan</Link> put what they need
                here.
              </>
            )}
          </p>
        )}
        {toBuy.length > 0 && showRows(toBuy, 'to-buy')}
        {rows.length > 0 && rows.every((row) => row.ticked) && (
          <p className={styles.status}>Everything’s ticked.</p>
        )}
        {kept.length > 0 && (
          <section className={styles.section} aria-labelledby="shopping-kept">
            <h2 id="shopping-kept" className={styles.subheading}>
              Left from last time
            </h2>
            {showRows(kept, 'kept')}
          </section>
        )}
        {optional.length > 0 && (
          <section
            className={styles.section}
            aria-labelledby="shopping-optional"
          >
            <h2 id="shopping-optional" className={styles.subheading}>
              Optional
            </h2>
            {showRows(optional, 'optional')}
          </section>
        )}
        {ticked.length > 0 && (
          <details className={styles.section}>
            <summary className={styles.summary}>
              Ticked ({ticked.length})
            </summary>
            {showRows(ticked, 'ticked')}
          </details>
        )}
        {editing && (
          <div className={styles.stop}>
            <button
              type="button"
              onClick={() => {
                setEditing(false)
                heading.current?.focus({ preventScroll: true })
              }}
            >
              Stop editing
            </button>
          </div>
        )}
        {/* What's only left from last time isn't a shop to finish yet. */}
        {!editing && rows.some((row) => row.group !== 'kept' || row.ticked) && (
          <Finish
            left={left}
            saving={done.isPending}
            onFinish={(keep) => {
              setFailed(false)
              done.mutate(
                { keep },
                {
                  onError: () => setFailed(true),
                  onSuccess: ({ done_at }) => {
                    setHeld(new Map())
                    setDoneAt(done_at)
                  },
                },
              )
            }}
          />
        )}
      </main>
      <Outlet />
    </>
  )
}

/** Where focus goes once a row leaves its group, or is renamed (by the names it
 * may then be known from). */
type Refocus =
  { group: string; index: number; key: string } | { renamed: string[] }

/** The row with focus, if it's about to leave its group. */
function leaving(page: HTMLElement | null): Refocus | undefined {
  const button = document.activeElement
  const row = button?.closest<HTMLElement>('[data-key]')
  const group = row?.parentElement?.dataset.group
  if (!button || !row || !group || !page?.contains(row)) return
  const isTicked = button.getAttribute('aria-pressed') === 'true'
  if (isTicked === (group === 'ticked')) return
  const index = [...row.parentElement!.children].indexOf(row)
  return { group, index, key: row.dataset.key! }
}

/** What to focus: nothing until the change shows. */
function refocusTarget(
  page: HTMLElement,
  refocus: Refocus,
): HTMLElement | null | undefined {
  if ('renamed' in refocus) {
    const buttons = page.querySelectorAll<HTMLElement>('[data-names]')
    return [...buttons].find((button) => {
      const names: string[] = JSON.parse(button.dataset.names!)
      return (
        names[0] !== refocus.renamed[0] &&
        refocus.renamed.some((name) => names.includes(name))
      )
    })
  }
  const group = `[data-group="${refocus.group}"]`
  if (page.querySelector(`${group} > [data-key="${refocus.key}"]`)) return null
  const rows = page.querySelectorAll(`${group} > li`)
  const next = rows[Math.min(refocus.index, rows.length - 1)]
  return next?.querySelector('button') ?? page.querySelector<HTMLElement>('h1')
}

/** Add anything to the list, kept as typed. */
function AddItem({
  rows,
  onAdd,
}: {
  rows: ShoppingRow[]
  onAdd: (name: string, onError: () => void) => void
}) {
  const [name, setName] = useState('')
  // It may land further down than the screen shows.
  const [said, setSaid] = useState('')
  useEffect(() => {
    if (!said) return
    const timer = setTimeout(() => setSaid(''), 5000)
    return () => clearTimeout(timer)
  }, [said])
  return (
    <form
      className={styles.add}
      onSubmit={(event) => {
        event.preventDefault()
        const typed = name.trim()
        if (!typed) return
        setName('')
        const same = rows.some(
          (row) =>
            !row.ingredient &&
            !row.ticked &&
            row.name.toLowerCase() === typed.toLowerCase(),
        )
        setSaid(same ? `${typed} is already on the list` : `Added ${typed}`)
        if (same) return
        // Put back if it couldn't be saved, unless another has been started.
        onAdd(typed, () => {
          setName((now) => now || typed)
          setSaid('')
        })
      }}
    >
      <input
        type="text"
        aria-label="Add something to the list"
        placeholder="Add something, such as bin bags"
        value={name}
        maxLength={100}
        enterKeyHint="done"
        onChange={(event) => {
          setName(event.target.value)
          setSaid('')
        }}
      />
      {name.trim() && <button type="submit">Add</button>}
      <p role="status">{said}</p>
    </form>
  )
}

/** The recipes whose shopping isn't on the list until I write it. */
function WithoutIngredients({ recipes }: { recipes: RecipeNameResponse[] }) {
  return (
    <p className={styles.note}>
      No ingredient list for{' '}
      {recipes.map((recipe, index) => (
        <Fragment key={recipe.id}>
          {index > 0 && (index === recipes.length - 1 ? ' or ' : ', ')}
          <Link
            to="/shopping/recipes/$id"
            params={{ id: recipe.id }}
            resetScroll={false}
          >
            {recipe.name}
          </Link>
        </Fragment>
      ))}
      . Tap {recipes.length === 1 ? 'it' : 'one'} to write it.
    </p>
  )
}

/** Said once the shop is finished, with a way back. */
function ShoppingDone({
  undoing,
  onUndo,
}: {
  undoing: boolean
  onUndo: () => void
}) {
  // The button that was tapped has gone, so focus comes here.
  const said = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    said.current?.focus()
    said.current?.scrollIntoView?.({ block: 'center' })
  }, [])
  return (
    <div className={styles.finished}>
      <p ref={said} tabIndex={-1} role="status">
        Shopping done
      </p>
      <button type="button" disabled={undoing} onClick={onUndo}>
        Undo
      </button>
    </div>
  )
}

const NAMED = 5

/** Finish the shop, asking what to do with anything not ticked. */
function Finish({
  left,
  saving,
  onFinish,
}: {
  left: ShoppingRow[]
  saving: boolean
  onFinish: (keep: boolean) => void
}) {
  const [asking, setAsking] = useState(false)
  // So "Keep shopping" leaves focus on the button it brings back.
  const [asked, setAsked] = useState(false)
  // The rest was ticked from the list above while it asked: that's an answer.
  if (asking && left.length === 0) setAsking(false)
  // It's taller than the button it replaces, so it may start below the screen.
  const question = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (asking) question.current?.scrollIntoView?.({ block: 'nearest' })
  }, [asking])
  if (asking && left.length > 0) {
    const named = left.slice(0, NAMED).map((row) => row.name)
    const more = left.length - named.length
    return (
      <div
        ref={question}
        className={styles.asking}
        role="group"
        aria-label="What isn’t ticked"
      >
        <p>
          {left.length === 1
            ? '1 thing isn’t ticked: '
            : `${left.length} things aren’t ticked: `}
          {named.join(', ')}
          {more > 0 && ` and ${more} more`}
        </p>
        {/* It replaces the button that had focus. */}
        <button
          type="button"
          autoFocus
          className={styles.primary}
          disabled={saving}
          onClick={() => onFinish(true)}
        >
          Keep {left.length === 1 ? 'it' : 'them'} for next time
        </button>
        <button type="button" disabled={saving} onClick={() => onFinish(false)}>
          I don’t need {left.length === 1 ? 'it' : 'them'}
        </button>
        <button
          type="button"
          className={styles.quiet}
          onClick={() => {
            setAsking(false)
            setAsked(true)
          }}
        >
          Keep shopping
        </button>
      </div>
    )
  }
  return (
    <button
      type="button"
      className={`${styles.primary} ${styles.finish}`}
      autoFocus={asked}
      disabled={saving}
      onClick={() => (left.length > 0 ? setAsking(true) : onFinish(false))}
    >
      Done shopping
    </button>
  )
}
