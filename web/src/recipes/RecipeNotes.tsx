import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useId, useRef } from 'react'

import { type RecipeDetailsResponse, setNotes } from '../api/generated'
import { recipeKeys } from './recipeKeys'
import styles from './RecipeNotes.module.css'

/** The API refuses longer notes. */
const MAX_LENGTH = 2000

interface Props {
  recipe: Pick<RecipeDetailsResponse, 'id' | 'notes'>
}

/** My notes on a recipe, saved when I leave the box or close the recipe. */
export function RecipeNotes({ recipe }: Props) {
  const queryClient = useQueryClient()
  const id = useId()
  const { id: recipeId } = recipe
  const typed = useRef(recipe.notes ?? '')
  const saved = useRef(recipe.notes ?? '')

  const save = useMutation({
    mutationFn: (notes: string) => setNotes(recipeId, { notes }),
    onSuccess: (ratings) => {
      saved.current = ratings.notes ?? ''
      queryClient.setQueryData<RecipeDetailsResponse>(
        recipeKeys.detail(recipeId),
        (details) => details && { ...details, notes: ratings.notes },
      )
    },
  })
  const { mutate } = save
  const saveIfChanged = useCallback(() => {
    if (typed.current.trim() !== saved.current) mutate(typed.current)
  }, [mutate])

  // Escape closes the recipe without leaving the box first.
  useEffect(() => saveIfChanged, [saveIfChanged])

  return (
    <div className={styles.notes}>
      <label htmlFor={id}>Notes</label>
      <textarea
        id={id}
        defaultValue={recipe.notes ?? ''}
        maxLength={MAX_LENGTH}
        placeholder="What wasn’t great, or what to change next time"
        onChange={(event) => {
          typed.current = event.target.value
        }}
        onBlur={saveIfChanged}
      />
      {save.isError ? (
        <p role="alert">Your notes couldn’t be saved. They’re still here.</p>
      ) : (
        <p className={styles.status} role="status">
          {save.isPending ? 'Saving…' : save.isSuccess ? 'Saved' : ''}
        </p>
      )}
    </div>
  )
}
