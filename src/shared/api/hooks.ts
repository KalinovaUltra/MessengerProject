import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { QueryClient } from '@tanstack/react-query'
import { useAuthStore } from '../auth/authStore'
import { createChat, getChannel, getChannelMessages, getChannels, sendMessage } from './channels'
import type { CreateChatData } from './channels'
import { login } from './auth'
import { getMe, getUsers, updateMe } from './users'
import type { ChannelListItem, Message, UpdateMeData } from './types'

interface SendMessageVariables {
  channelId: number
  text: string
  file?: File
}

interface OptimisticMessageContext {
  queryKey: readonly ['channels', number, 'messages']
  optimisticId: number
}

let nextOptimisticMessageId = -1

function requireCurrentUserId(): number {
  const userId = useAuthStore.getState().user?.id
  if (!userId) {
    throw new Error('You must be logged in to send messages')
  }
  return userId
}

function addMessageToCache(queryClient: QueryClient, message: Message) {
  if (message.channel_id === null) return
  queryClient.setQueryData<ChannelListItem[]>(['channels'], (channels) => {
    if (!channels) return channels
    const channelIndex = channels.findIndex((channel) => channel.id === message.channel_id)
    if (channelIndex < 0) return channels

    const channel = channels[channelIndex]
    const oldActivity = channel.latest_message_at ?? channel.created_at
    const messageIsNewer =
      message.created_at !== null &&
      (!oldActivity || new Date(message.created_at).getTime() > new Date(oldActivity).getTime())
    const updatedChannel = {
      ...channel,
      latest_message_at: messageIsNewer ? message.created_at : channel.latest_message_at,
    }

    return [updatedChannel, ...channels.filter((item) => item.id !== message.channel_id)].sort(
      (a, b) => {
        const aActivity = new Date(a.latest_message_at ?? a.created_at ?? 0).getTime()
        const bActivity = new Date(b.latest_message_at ?? b.created_at ?? 0).getTime()
        return bActivity - aActivity || b.id - a.id
      },
    )
  })

  const queryKey = ['channels', message.channel_id, 'messages'] as const

  queryClient.setQueryData<Message[]>(queryKey, (messages) => {
    if (!messages) return messages
    if (messages.some((item) => item.id === message.id)) return messages

    const optimisticIndex = messages.findIndex(
      (item) => item.id < 0 && item.user_id === message.user_id && item.text === message.text,
    )
    if (optimisticIndex >= 0) {
      return messages.map((item, index) => (index === optimisticIndex ? message : item))
    }

    return [...messages, message]
  })
}

export function useLogin() {
  const queryClient = useQueryClient()
  const setUser = useAuthStore((state) => state.setUser)

  return useMutation({
    mutationFn: ({ username, password }: { username: string; password: string }) =>
      login(username, password),
    onSuccess: (user) => {
      queryClient.clear()
      setUser(user)
    },
  })
}

export function useChannels() {
  return useQuery({
    queryKey: ['channels'],
    queryFn: getChannels,
  })
}

export function useUsers() {
  const userId = useAuthStore((state) => state.user?.id)
  return useQuery({
    queryKey: ['users', 'available', userId],
    queryFn: getUsers,
    enabled: userId !== undefined,
  })
}

export function useCreateChat() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (data: CreateChatData) => createChat(data),
    onSuccess: async (chat) => {
      queryClient.setQueryData<ChannelListItem[]>(['channels'], (channels) =>
        channels
          ? [
              { ...chat, latest_message_at: null },
              ...channels.filter((channel) => channel.id !== chat.id),
            ]
          : channels,
      )
      await queryClient.invalidateQueries({ queryKey: ['channels'], exact: true })
    },
  })
}

export function useChannel(channelId: number) {
  return useQuery({
    queryKey: ['channels', channelId],
    queryFn: () => getChannel(channelId),
    enabled: Number.isSafeInteger(channelId) && channelId > 0,
  })
}

export function useChannelMessages(channelId: number, enabled = true) {
  return useQuery({
    queryKey: ['channels', channelId, 'messages'],
    queryFn: () => getChannelMessages(channelId),
    enabled: enabled && Number.isSafeInteger(channelId) && channelId > 0,
  })
}

export function useSendMessage() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ channelId, text, file }: SendMessageVariables) =>
      sendMessage(channelId, text, requireCurrentUserId(), file),
    onMutate: async ({ channelId, text }) => {
      const queryKey = ['channels', channelId, 'messages'] as const
      await queryClient.cancelQueries({ queryKey })

      const optimisticId = nextOptimisticMessageId--
      const optimisticMessage: Message = {
        id: optimisticId,
        channel_id: channelId,
        user_id: requireCurrentUserId(),
        author_name: null,
        text,
        file_url: null,
        created_at: new Date().toISOString(),
      }

      queryClient.setQueryData<Message[]>(queryKey, (messages) => [
        ...(messages ?? []),
        optimisticMessage,
      ])

      return { queryKey, optimisticId } satisfies OptimisticMessageContext
    },
    onError: (_error, _variables, context) => {
      if (!context) return
      queryClient.setQueryData<Message[]>(
        context.queryKey,
        (messages) => messages?.filter((message) => message.id !== context.optimisticId) ?? [],
      )
    },
    onSuccess: (message, _variables, context) => {
      if (!context) return
      queryClient.setQueryData<Message[]>(context.queryKey, (messages) => {
        if (!messages) return [message]
        if (messages.some((item) => item.id === message.id)) {
          return messages.filter((item) => item.id !== context.optimisticId)
        }
        return messages.map((item) => (item.id === context.optimisticId ? message : item))
      })
    },
    onSettled: async (_message, _error, { channelId }) => {
      await Promise.all([
        queryClient.invalidateQueries({
          queryKey: ['channels', channelId],
        }),
        queryClient.invalidateQueries({
          queryKey: ['channels'],
          exact: true,
        }),
      ])
    },
  })
}

export function useMe() {
  const userId = useAuthStore((state) => state.user?.id)
  return useQuery({
    queryKey: ['users', 'me', userId],
    queryFn: getMe,
    enabled: userId !== undefined,
  })
}

export function useUpdateMe() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: UpdateMeData) => updateMe(data),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['users', 'me'] }),
  })
}

export { addMessageToCache }
