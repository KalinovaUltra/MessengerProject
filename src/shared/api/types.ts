export type ChatType = 'channel' | 'group' | 'private'

export interface Channel {
  id: number
  title: string
  type: ChatType
  owner_id: number | null
  description: string | null
  avatar_url: string | null
  created_at: string | null
}

export interface ChannelListItem extends Channel {
  latest_message_at: string | null
}

export interface Message {
  id: number
  channel_id: number | null
  user_id: number | null
  author_name: string | null
  text: string
  file_url: string | null
  created_at: string | null
}

export interface ChannelDetails extends Channel {
  latest_message:
    | (Message & {
        username: string | null
        display_name: string | null
      })
    | null
}

export interface User {
  id: number
  username: string
  display_name: string
  avatar_url: string | null
  bio: string | null
  created_at: string | null
}

export type UpdateMeData = Partial<Pick<User, 'display_name' | 'bio' | 'avatar_url'>>
