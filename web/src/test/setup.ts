import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterAll, afterEach, beforeAll } from 'vitest'

import { server } from './server'

// jsdom has no scrolling; the router scrolls to the top on each page.
window.scrollTo = () => {}

// Nor modal dialogs: enough of them to open one, and close it with Escape.
HTMLDialogElement.prototype.showModal = function () {
  this.open = true
  const escape = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && this.open) this.close()
  }
  this.ownerDocument.addEventListener('keydown', escape)
}
HTMLDialogElement.prototype.close = function () {
  this.open = false
  this.dispatchEvent(new Event('close'))
}

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }))
afterEach(() => {
  server.resetHandlers()
  cleanup()
})
afterAll(() => server.close())
