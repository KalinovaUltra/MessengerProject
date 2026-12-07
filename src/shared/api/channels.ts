import { apiFetch } from './client'
import type { ChannelDetails, ChannelListItem, Message } from './types'

export function getChannels(): Promise<ChannelListItem[]> {
  return apiFetch<ChannelListItem[]>('/channels')
}

export function getChannel(id: number): Promise<ChannelDetails> {
  return apiFetch<ChannelDetails>(`/channels/${encodeURIComponent(id)}`)
}

export function getChannelMessages(id: number): Promise<Message[]> {
  return apiFetch<Message[]>(`/channels/${encodeURIComponent(id)}/messages`)
}

export function sendMessage(id: number, text: string, userId: number): Promise<Message> {
  return apiFetch<Message>(`/channels/${encodeURIComponent(id)}/messages`, {
    method: 'POST',
    body: JSON.stringify({ text, userId }),
  })
}
