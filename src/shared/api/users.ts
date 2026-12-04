import { apiFetch } from './client'
import type { UpdateMeData, User } from './types'

export function getMe(): Promise<User> {
  return apiFetch<User>('/users/me')
}

export function updateMe(data: UpdateMeData): Promise<User> {
  return apiFetch<User>('/users/me', {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}
