import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'

import { type RecipeDetailsResponse, writeIngredients } from '../api/generated'
import { recipeKeys } from './recipeKeys'
import { showChange } from './showChange'
import styles from './WriteIngredients.module.css'

/** Lists I've started but not saved, by recipe, so closing the recipe doesn't
 * lose them. */
const drafts = new Map<number, string>()

interface Props {
  recipe: RecipeDetailsResponse
  /** Called once it's saved, or given up, when changing a list I wrote. */
  onClose?: () => void
}

/** Write the ingredient list of a recipe that came without one, or change it. */
export function WriteIngredients({ recipe, onClose }: Props) {
  const queryClient = useQueryClient()
  const hintId = useId()
  const written = recipe.ingredients?.map((line) => line.text).join('\n') ?? ''
  const [text, setText] = useState(drafts.get(recipe.id) ?? written)
  const save = useMutation({
    mutationFn: (lines: string[]) => writeIngredients(recipe.id, { lines }),
    onSuccess: (saved) => {
      drafts.delete(recipe.id)
      queryClient.setQueryData(recipeKeys.detail(recipe.id), saved)
      const { has_ingredients } = saved
      showChange(queryClient, recipe.id, { has_ingredients })
      void queryClient.invalidateQueries({ queryKey: recipeKeys.shopping() })
      onClose?.()
    },
  })
  const type = (typed: string) => {
    setText(typed)
    drafts.set(recipe.id, typed)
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
        autoFocus={!!onClose}
        rows={Math.max(4, text.split('\n').length + 1)}
        placeholder={'2 cucumbers\n1 garlic clove\nchilli flakes'}
        value={text}
        onChange={(event) => type(event.target.value)}
      />
      <p id={hintId} className={styles.hint}>
        One ingredient on each line.
      </p>
      <div className={styles.buttons}>
        <button
          type="submit"
          disabled={save.isPending || text.trim() === written}
        >
          Save ingredients
        </button>
        {onClose && (
          <button
            type="button"
            onClick={() => {
              drafts.delete(recipe.id)
              onClose()
            }}
          >
            Cancel
          </button>
        )}
      </div>
      {save.isError && (
        <p role="alert">
          The ingredients couldn’t be saved. They’re still here to try again.
        </p>
      )}
    </form>
  )
}
