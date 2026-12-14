import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

import {
  type RecipeDetailsResponse,
  type RecipeSummaryResponse,
  setNotes,
} from '../api/generated'
import { recipeKeys } from './recipeKeys'
import styles from './RecipeNotes.module.css'

/** The API refuses longer notes. */
const MAX_LENGTH = 2000

/** Notes that couldn't be saved, by recipe, so closing the recipe doesn't lose
 * them: they're shown when it's opened again. */
const unsaved = new Map<number, string>()

interface Props {
  recipe: Pick<RecipeSummaryResponse, 'id' | 'notes'>
}

/** My notes on a recipe, once I've cooked it or written some. Once shown, the
 * box stays until the recipe is closed, so clearing the verdict can't hide it. */
export function RecipeNotes({
  recipe,
}: {
  recipe: Pick<RecipeSummaryResponse, 'id' | 'notes' | 'verdict'>
}) {
  const [shown, setShown] = useState(false)
  const show =
    recipe.verdict !== null || !!recipe.notes || unsaved.has(recipe.id)
  if (show && !shown) setShown(true)
  return show || shown ? <NotesBox recipe={recipe} /> : null
}

/** The notes box, saved when I leave it or close the recipe. */
export function NotesBox({ recipe }: Props) {
  const queryClient = useQueryClient()
  const id = useId()
  const { id: recipeId } = recipe
  const [draft] = useState(() => unsaved.get(recipeId))
  const shown = draft ?? recipe.notes ?? ''
  const typed = useRef(shown)
  // What was last sent, so the same notes aren't sent twice: null when it's
  // unknown whether they were saved.
  const sent = useRef<string | null>(
    draft === undefined ? (recipe.notes ?? '') : null,
  )
  const box = useRef<HTMLTextAreaElement>(null)

  // Notes saved from another box for this recipe (its card's, or its details')
  // replace these, unless I'm writing here or these couldn't be saved.
  const saved = recipe.notes ?? ''
  useEffect(() => {
    if (!box.current || document.activeElement === box.current) return
    if (sent.current === null || saved === typed.current.trim()) return
    box.current.value = saved
    typed.current = saved
    sent.current = saved
  }, [saved])

  const save = useMutation({
    // One recipe's notes are saved in the order they were written.
    scope: { id: `notes-${recipeId}` },
    mutationFn: (notes: string) => setNotes(recipeId, { notes }),
    onSuccess: ({ notes }) => {
      unsaved.delete(recipeId)
      queryClient.setQueriesData<RecipeSummaryResponse[]>(
        { queryKey: recipeKeys.lists() },
        (list) => list?.map((r) => (r.id === recipeId ? { ...r, notes } : r)),
      )
      queryClient.setQueryData<RecipeDetailsResponse>(
        recipeKeys.detail(recipeId),
        (details) => details && { ...details, notes },
      )
    },
    onError: (_error, notes) => {
      unsaved.set(recipeId, notes)
      sent.current = null
    },
  })
  const { mutate } = save
  const saveIfChanged = useCallback(() => {
    const notes = typed.current.trim()
    if (notes === sent.current) return
    sent.current = notes
    mutate(notes)
  }, [mutate])

  // Escape closes the recipe without leaving the box first.
  useEffect(() => saveIfChanged, [saveIfChanged])

  const failed = save.isError || (save.isIdle && draft !== undefined)
  return (
    <div className={styles.notes}>
      <label htmlFor={id}>Notes</label>
      <textarea
        ref={box}
        id={id}
        defaultValue={shown}
        maxLength={MAX_LENGTH}
        placeholder="What wasn’t great, or what to change next time"
        onChange={(event) => {
          typed.current = event.target.value
        }}
        onBlur={saveIfChanged}
      />
      {/* One live region, there from the start, so each change is announced. */}
      <p className={failed ? styles.error : styles.status} role="status">
        {failed
          ? 'Your notes couldn’t be saved. They’re still here: leave the box to try again.'
          : save.isPending
            ? 'Saving…'
            : save.isSuccess
              ? 'Saved'
              : ''}
      </p>
    </div>
  )
}
