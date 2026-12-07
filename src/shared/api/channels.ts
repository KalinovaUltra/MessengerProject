import { apiFetch } from './client'
import type { ChatType, Channel, ChannelDetails, ChannelListItem, Message } from './types'

export interface CreateChatData {
  title?: string
  type: ChatType
  member_ids: number[]
}

export function getChannels(): Promise<ChannelListItem[]> {
  return apiFetch<ChannelListItem[]>('/channels')
}

export function createChat(data: CreateChatData): Promise<Channel> {
  return apiFetch<Channel>('/channels', {
    method: 'POST',
    body: JSON.stringify(data),
  })
}

export function getChannel(id: number): Promise<ChannelDetails> {
  return apiFetch<ChannelDetails>(`/channels/${encodeURIComponent(id)}`)
}

export function getChannelMessages(id: number): Promise<Message[]> {
  return apiFetch<Message[]>(`/channels/${encodeURIComponent(id)}/messages`)
}

export function sendMessage(
  id: number,
  text: string,
  userId: number,
  file?: File,
): Promise<Message> {
  const body = new FormData()
  body.append('text', text)
  body.append('userId', String(userId))
  if (file) body.append('file', file)

  return apiFetch<Message>(`/channels/${encodeURIComponent(id)}/messages`, {
    method: 'POST',
    body,
  })
}
