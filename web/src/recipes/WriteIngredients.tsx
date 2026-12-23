import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'

import { type RecipeDetailsResponse, writeIngredients } from '../api/generated'
import { ApiError } from '../api/fetch'
import { draftOf, dropDraft, keepDraft } from './ingredientDrafts'
import { recipeKeys } from './recipeKeys'
import { showChange } from './showChange'
import styles from './WriteIngredients.module.css'

interface Props {
  recipe: RecipeDetailsResponse
  /** Called once it's saved, or given up. */
  onDone: () => void
}

/** Write the ingredient list of a recipe that came without one, or change it. */
export function WriteIngredients({ recipe, onDone }: Props) {
  const queryClient = useQueryClient()
  const hintId = useId()
  const written = recipe.ingredients?.map((line) => line.text).join('\n') ?? ''
  const [started] = useState(() => draftOf(recipe.id))
  const [text, setText] = useState(started ?? written)
  const changing = recipe.ingredients !== null
  const unsaved = text.trim() !== written
  const save = useMutation({
    mutationFn: (lines: string[]) => writeIngredients(recipe.id, { lines }),
    onSuccess: (saved) => {
      dropDraft(recipe.id)
      queryClient.setQueryData(recipeKeys.detail(recipe.id), saved)
      const { has_ingredients } = saved
      showChange(queryClient, recipe.id, { has_ingredients })
      void queryClient.invalidateQueries({ queryKey: recipeKeys.shopping() })
      onDone()
    },
  })
  const type = (typed: string) => {
    setText(typed)
    if (typed.trim() === written) dropDraft(recipe.id)
    else keepDraft(recipe.id, typed)
  }
  return (
    <form
      className={styles.write}
      onSubmit={(event) => {
        event.preventDefault()
        save.mutate(text.split('\n'))
      }}
    >
      <textarea
        aria-label="Ingredients"
        aria-describedby={hintId}
        autoFocus={changing && started === null}
        rows={Math.max(4, text.split('\n').length + 1)}
        placeholder={'2 cucumbers\n1 garlic clove\nchilli flakes'}
        value={text}
        readOnly={save.isPending}
        onChange={(event) => type(event.target.value)}
      />
      <p id={hintId} className={styles.hint}>
        One ingredient on each line.{unsaved && ' Not saved yet.'}
      </p>
      <div className={styles.buttons}>
        <button type="submit" disabled={save.isPending || !unsaved}>
          Save ingredients
        </button>
        {changing && (
          <button
            type="button"
            onClick={() => {
              dropDraft(recipe.id)
              onDone()
            }}
          >
            Cancel
          </button>
        )}
      </div>
      {save.isError && (
        <p role="alert">
          {save.error instanceof ApiError && save.error.status === 422
            ? 'That’s too long to save: up to 100 lines, of 200 characters each.'
            : 'The ingredients couldn’t be saved. They’re still here to try again.'}
        </p>
      )}
    </form>
  )
}
