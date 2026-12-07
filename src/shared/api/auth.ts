import { apiFetch } from './client'
import type { User } from './types'

export function login(username: string, password: string): Promise<User> {
  return apiFetch<User>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  })
}
