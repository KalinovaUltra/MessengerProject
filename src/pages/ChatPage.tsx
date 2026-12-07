import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent, KeyboardEvent, UIEvent } from 'react'
import { ArrowLeft, FileText, Paperclip, Send, X } from 'lucide-react'
import { Link, Navigate, useParams } from 'react-router-dom'
import { API_BASE_URL } from '../shared/api/client'
import { useChannel, useChannelMessages, useSendMessage } from '../shared/api/hooks'
import type { Message } from '../shared/api/types'
import LogoutButton from '../shared/auth/LogoutButton'
import { useAuthStore } from '../shared/auth/authStore'
import { getChatTypeLabel } from '../shared/lib/chatType'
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
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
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
    if ((!text && !selectedFile) || sendMessage.isPending) return

    sendMessage.mutate(
      { channelId, text, file: selectedFile ?? undefined },
      {
        onSuccess: () => {
          setDraft('')
          setSelectedFile(null)
        },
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
        <ChannelAvatar title={channel?.title ?? 'Чат'} src={channel?.avatar_url} />
        <div className="chat-channel-info">
          <h1>{channel?.title ?? (channelQuery.isPending ? 'Загрузка...' : 'Чат')}</h1>
          <span>
            {channelQuery.isPending
              ? 'Подключение...'
              : channelQuery.isError
                ? 'Не удалось загрузить чат'
                : channel
                  ? getChatTypeLabel(channel.type)
                  : ''}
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
                  <MessageBubble key={message.id} message={message} currentUserId={currentUserId} />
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
            {selectedFile && (
              <div className="message-attachment-preview">
                <Paperclip aria-hidden="true" size={16} />
                <span title={selectedFile.name}>{selectedFile.name}</span>
                <button
                  aria-label="Убрать вложение"
                  disabled={sendMessage.isPending}
                  onClick={() => setSelectedFile(null)}
                  type="button"
                >
                  <X size={15} />
                </button>
              </div>
            )}
            <div className="message-composer-controls">
              <input
                accept=".jpg,.jpeg,.png,.gif,.webp,.pdf,.txt,.csv,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip"
                hidden
                onChange={(event) => {
                  const file = event.target.files?.[0]
                  if (file) {
                    setSelectedFile(file)
                    sendMessage.reset()
                  }
                  event.target.value = ''
                }}
                ref={fileInputRef}
                type="file"
              />
              <button
                aria-label="Прикрепить файл"
                className="message-attachment-button"
                disabled={sendMessage.isPending}
                onClick={() => fileInputRef.current?.click()}
                title="Прикрепить файл"
                type="button"
              >
                <Paperclip size={19} />
              </button>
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
                className="message-send-button"
                disabled={(!draft.trim() && !selectedFile) || sendMessage.isPending}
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
  const fileUrl = message.file_url ? getPublicFileUrl(message.file_url) : null

  return (
    <div className={`chat-message ${isOwnMessage ? 'chat-message-own' : 'chat-message-incoming'}`}>
      <div className="message-bubble">
        {!isOwnMessage && message.author_name && (
          <span className="message-author">{message.author_name}</span>
        )}
        {message.text && <p>{message.text}</p>}
        {fileUrl && isImageFile(fileUrl) && (
          <a className="message-image-link" href={fileUrl} rel="noreferrer" target="_blank">
            <img alt={getFileName(fileUrl)} className="message-image" src={fileUrl} />
          </a>
        )}
        {fileUrl && !isImageFile(fileUrl) && (
          <a className="message-file" download href={fileUrl} rel="noreferrer" target="_blank">
            <FileText aria-hidden="true" size={19} />
            <span>
              <strong>Скачать файл</strong>
              <small>{getFileName(fileUrl)}</small>
            </span>
          </a>
        )}
        <time dateTime={message.created_at ?? undefined}>{formatTime(message.created_at)}</time>
      </div>
    </div>
  )
}

function getPublicFileUrl(fileUrl: string): string {
  const apiOrigin = API_BASE_URL.startsWith('/')
    ? window.location.origin
    : new URL(API_BASE_URL).origin
  const parsedUrl = new URL(fileUrl, apiOrigin)
  return `${apiOrigin}${parsedUrl.pathname}${parsedUrl.search}${parsedUrl.hash}`
}

function getFileName(fileUrl: string): string {
  const fileName = decodeURIComponent(fileUrl.split(/[?#]/, 1)[0].split('/').pop() || 'Файл')
  return fileName.replace(/^[0-9a-f-]{36}-/i, '')
}

function isImageFile(fileUrl: string): boolean {
  return /\.(?:jpe?g|png|gif|webp)$/i.test(fileUrl.split(/[?#]/, 1)[0])
}

export default ChatPage
