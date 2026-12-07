import { Capacitor } from '@capacitor/core'
import { useAuthStore } from '../auth/authStore'

export const API_BASE_URL = import.meta.env.DEV
  ? '/api'
  : (import.meta.env.VITE_API_BASE_URL ??
    (Capacitor.isNativePlatform() ? 'http://10.0.2.2:3001/api' : 'http://localhost:3001/api'))

export class ApiError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

function getErrorMessage(data: unknown): string | undefined {
  if (
    typeof data === 'object' &&
    data !== null &&
    'error' in data &&
    typeof data.error === 'string'
  ) {
    return data.error
  }
  return undefined
}

export async function apiFetch<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers)
  headers.set('Accept', 'application/json')
  const userId = useAuthStore.getState().user?.id
  if (userId) {
    headers.set('X-User-Id', String(userId))
  }
  const isFormData = typeof FormData !== 'undefined' && options.body instanceof FormData
  if (options.body && !isFormData && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  })
  const responseText = await response.text()
  let data: unknown

  if (responseText) {
    try {
      data = JSON.parse(responseText)
    } catch {
      if (response.ok) {
        throw new Error('The API returned an invalid JSON response.')
      }
    }
  }

  if (!response.ok) {
    throw new ApiError(
      getErrorMessage(data) ?? `Request failed with status ${response.status}.`,
      response.status,
    )
  }

  if (data === undefined) {
    throw new Error('The API returned an empty response.')
  }

  return data as T
}
