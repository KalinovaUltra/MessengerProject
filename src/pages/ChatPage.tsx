import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, UIEvent } from 'react'
import { ArrowLeft, Send } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { useChannel, useChannelMessages, useSendMessage } from '../shared/api/hooks'
import type { Message } from '../shared/api/types'
import LogoutButton from '../shared/auth/LogoutButton'
import { useAuthStore } from '../shared/auth/authStore'
import './ChatPage.css'

function formatTime(value: string | null): string {
  if (!value) return ''
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return date.toLocaleTimeString('ru-RU', {
    hour: '2-digit',
    minute: '2-digit',
  })
}

function ChannelAvatar({ title, src }: { title: string; src: string | null | undefined }) {
  const [imageFailed, setImageFailed] = useState(false)
  const initial = Array.from(title.trim())[0]?.toLocaleUpperCase('ru-RU') || '?'

  if (src && !imageFailed) {
    return (
      <img className="chat-channel-avatar" src={src} alt="" onError={() => setImageFailed(true)} />
    )
  }

  return <span className="chat-channel-avatar chat-channel-avatar-fallback">{initial}</span>
}

function MessageSkeleton() {
  return (
    <div className="message-loading" role="status" aria-label="Загрузка сообщений">
      <span className="message-skeleton incoming-skeleton" />
      <span className="message-skeleton outgoing-skeleton" />
      <span className="message-skeleton incoming-skeleton short-skeleton" />
    </div>
  )
}

function ChatPage() {
  const { id } = useParams<{ id: string }>()
  const channelId = Number(id)
  const validChannelId = Number.isSafeInteger(channelId) && channelId > 0
  const channelQuery = useChannel(channelId)
  const messagesQuery = useChannelMessages(channelId, channelQuery.isSuccess)
  const sendMessage = useSendMessage()
  const currentUserId = useAuthStore((state) => state.user?.id)
  const [draft, setDraft] = useState('')
  const messageListRef = useRef<HTMLDivElement>(null)
  const shouldStickToBottom = useRef(true)

  const messages = useMemo(
    () =>
      [...(messagesQuery.data ?? [])].sort((a, b) => {
        const timeDifference =
          new Date(a.created_at ?? 0).getTime() - new Date(b.created_at ?? 0).getTime()
        return timeDifference || a.id - b.id
      }),
    [messagesQuery.data],
  )

  useEffect(() => {
    const list = messageListRef.current
    if (list && shouldStickToBottom.current) {
      list.scrollTo({ top: list.scrollHeight, behavior: 'smooth' })
    }
  }, [messages])

  if (!validChannelId) {
    return <Navigate to="/channels" replace />
  }

  const handleScroll = (event: UIEvent<HTMLDivElement>) => {
    const list = event.currentTarget
    shouldStickToBottom.current = list.scrollHeight - list.scrollTop - list.clientHeight < 120
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const text = draft.trim()
    if (!text || sendMessage.isPending) return

    sendMessage.mutate(
      { channelId, text },
      {
        onSuccess: () => setDraft(''),
      },
    )
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      event.currentTarget.form?.requestSubmit()
    }
  }

  const channel = channelQuery.data

  return (
    <main className="chat-page">
      <header className="chat-header">
        <Link className="chat-back-button" to="/channels" aria-label="Назад к каналам">
          <ArrowLeft size={21} />
        </Link>
        <ChannelAvatar title={channel?.title ?? 'Канал'} src={channel?.avatar_url} />
        <div className="chat-channel-info">
          <h1>{channel?.title ?? (channelQuery.isPending ? 'Загрузка...' : 'Канал')}</h1>
          <span>
            {channelQuery.isPending
              ? 'Подключение...'
              : channelQuery.isError
                ? 'Не удалось загрузить канал'
                : 'Канал'}
          </span>
        </div>
        <LogoutButton />
      </header>

      {channelQuery.isError ? (
        <section className="chat-state" role="alert">
          <p>{channelQuery.error.message}</p>
          <Link to="/channels">Вернуться к каналам</Link>
        </section>
      ) : (
        <>
          <div
            className="chat-message-list"
            onScroll={handleScroll}
            ref={messageListRef}
            role="log"
            aria-label="Сообщения канала"
            aria-live="polite"
          >
            {messagesQuery.isPending ? (
              <MessageSkeleton />
            ) : messagesQuery.isError && !messagesQuery.data ? (
              <div className="chat-state" role="alert">
                <p>{messagesQuery.error.message}</p>
                <button type="button" onClick={() => void messagesQuery.refetch()}>
                  Повторить
                </button>
              </div>
            ) : messages.length === 0 ? (
              <p className="chat-empty">Сообщений пока нет. Начните беседу.</p>
            ) : (
              <>
                {messages.map((message) => (
                  <MessageBubble
                    key={message.id}
                    message={message}
                    currentUserId={currentUserId}
                  />
                ))}
                {messagesQuery.isError && (
                  <p className="message-refresh-warning" role="status">
                    Не удалось обновить сообщения.
                  </p>
                )}
              </>
            )}
          </div>

          <form className="message-composer" onSubmit={handleSubmit}>
            {sendMessage.isError && (
              <p className="message-send-error" role="alert">
                {sendMessage.error.message}
              </p>
            )}
            <div className="message-composer-controls">
              <textarea
                aria-label="Текст сообщения"
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Написать сообщение..."
                rows={1}
                value={draft}
              />
              <button
                aria-label="Отправить сообщение"
                disabled={!draft.trim() || sendMessage.isPending}
                type="submit"
              >
                <span>Отправить</span>
                <Send size={17} />
              </button>
            </div>
          </form>
        </>
      )}
    </main>
  )
}

function MessageBubble({
  message,
  currentUserId,
}: {
  message: Message
  currentUserId: number | undefined
}) {
  const isOwnMessage = message.user_id === currentUserId

  return (
    <div className={`chat-message ${isOwnMessage ? 'chat-message-own' : 'chat-message-incoming'}`}>
      <div className="message-bubble">
        {!isOwnMessage && message.author_name && (
          <span className="message-author">{message.author_name}</span>
        )}
        <p>{message.text}</p>
        <time dateTime={message.created_at ?? undefined}>{formatTime(message.created_at)}</time>
      </div>
    </div>
  )
}

export default ChatPage
