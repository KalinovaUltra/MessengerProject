import { useEffect } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { io } from 'socket.io-client'
import { API_BASE_URL } from '../api/client'
import { addMessageToCache } from '../api/hooks'
import { useAuthStore } from './authStore'
import type { Message } from '../api/types'

export default function RealtimeSync() {
  const queryClient = useQueryClient()
  const userId = useAuthStore((state) => state.user?.id)

  useEffect(() => {
    if (!userId) return

    const socketUrl = API_BASE_URL.startsWith('/')
      ? window.location.origin
      : new URL(API_BASE_URL).origin
    const socket = io(socketUrl, {
      path: '/socket.io',
      auth: { userId },
    })

    socket.on('newMessage', (message: Message) => {
      if (message.channel_id !== null) {
        addMessageToCache(queryClient, message)
      }
    })

    return () => {
      socket.disconnect()
    }
  }, [queryClient, userId])

  return null
}
