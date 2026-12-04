import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  getChannel,
  getChannelMessages,
  getChannels,
  sendMessage,
} from './channels'
import { getMe, updateMe } from './users'
import type { Message, UpdateMeData } from './types'

interface SendMessageVariables {
  channelId: number
  text: string
}

interface OptimisticMessageContext {
  queryKey: readonly ['channels', number, 'messages']
  optimisticId: number
}

let nextOptimisticMessageId = -1

export function useChannels() {
  return useQuery({
    queryKey: ['channels'],
    queryFn: getChannels,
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
    refetchInterval: 3000,
  })
}

export function useSendMessage() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: ({ channelId, text }: SendMessageVariables) =>
      sendMessage(channelId, text),
    onMutate: async ({ channelId, text }) => {
      const queryKey = ['channels', channelId, 'messages'] as const
      await queryClient.cancelQueries({ queryKey })

      const optimisticId = nextOptimisticMessageId--
      const optimisticMessage: Message = {
        id: optimisticId,
        channel_id: channelId,
        user_id: 1,
        text,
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
        (messages) =>
          messages?.filter((message) => message.id !== context.optimisticId) ??
          [],
      )
    },
    onSuccess: (message, _variables, context) => {
      if (!context) return
      queryClient.setQueryData<Message[]>(context.queryKey, (messages) =>
        messages
          ? messages.map((item) =>
              item.id === context.optimisticId ? message : item,
            )
          : [message],
      )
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
  return useQuery({
    queryKey: ['users', 'me'],
    queryFn: getMe,
  })
}

export function useUpdateMe() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (data: UpdateMeData) => updateMe(data),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ['users', 'me'] }),
  })
}
