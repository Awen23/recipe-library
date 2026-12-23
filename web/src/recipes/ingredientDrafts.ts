// Ingredient lists I've started but not saved, kept in the tab: a phone may reload
// it while I'm in the YouTube app reading the list out of the video.
const key = (id: number) => `ingredients-${id}`

export const draftOf = (id: number) => sessionStorage.getItem(key(id))
export const keepDraft = (id: number, text: string) =>
  sessionStorage.setItem(key(id), text)
export const dropDraft = (id: number) => sessionStorage.removeItem(key(id))
