import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'

import { server } from './server'

// The app's first render can take over a second when the machine is busy.
configure({ asyncUtilTimeout: 3000 })

// jsdom has no scrolling; the router scrolls to the top on each page.
window.scrollTo = () => {}

// Nor modal dialogs: enough of them to open one, and cancel it with Escape.
const escape = (event: KeyboardEvent) => {
  if (event.key !== 'Escape') return
  const dialog = document.querySelector<HTMLDialogElement>('dialog[open]')
  const cancel = new Event('cancel', { cancelable: true })
  if (dialog?.dispatchEvent(cancel)) dialog.close()
}
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
  document.addEventListener('keydown', escape)
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
  document.removeEventListener('keydown', escape)
}

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  server.resetHandlers()
  cleanup()
})
afterAll(() => server.close())
