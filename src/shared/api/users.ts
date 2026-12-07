import { apiFetch } from './client'
import type { UpdateMeData, User } from './types'

export type ChatUser = Pick<User, 'id' | 'username' | 'display_name' | 'avatar_url'>

export function getUsers(): Promise<ChatUser[]> {
  return apiFetch<ChatUser[]>('/users')
}

export function getMe(): Promise<User> {
  return apiFetch<User>('/users/me')
}

export function updateMe(data: UpdateMeData): Promise<User> {
  return apiFetch<User>('/users/me', {
    method: 'PATCH',
    body: JSON.stringify(data),
  })
}
