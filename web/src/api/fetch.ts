/** An answer from the API that wasn't a success. */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, detail: string) {
    super(`The API answered ${status}: ${detail}`)
    this.name = 'ApiError'
    this.status = status
  }
}

/** Fetch from the API, and throw on an error so TanStack Query sees it. */
export async function apiFetch<T>(url: string, init: RequestInit): Promise<T> {
  const response = await fetch(url, init)
  if (!response.ok) {
    throw new ApiError(response.status, await response.text())
  }
  return (await response.json()) as T
}
