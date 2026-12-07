import type { ChatType } from '../api/types'

const chatTypeLabels: Record<ChatType, string> = {
  channel: 'Канал',
  group: 'Группа',
  private: 'Личный чат',
}

export function getChatTypeLabel(type: ChatType): string {
  return chatTypeLabels[type]
}
