import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { MessageCircle, Megaphone, UsersRound, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useCreateChat, useUsers } from '../shared/api/hooks'
import type { ChatType } from '../shared/api/types'
import './CreateChatModal.css'

interface CreateChatModalProps {
  onClose: () => void
}

const chatTypes: { value: ChatType; label: string; Icon: typeof MessageCircle }[] = [
  { value: 'private', label: 'Личный чат', Icon: MessageCircle },
  { value: 'group', label: 'Группа', Icon: UsersRound },
  { value: 'channel', label: 'Канал', Icon: Megaphone },
]

function CreateChatModal({ onClose }: CreateChatModalProps) {
  const [type, setType] = useState<ChatType>('private')
  const [title, setTitle] = useState('')
  const [selectedUserIds, setSelectedUserIds] = useState<number[]>([])
  const usersQuery = useUsers()
  const createChat = useCreateChat()
  const navigate = useNavigate()
  const isUserSelectionRequired = type !== 'channel'
  const canSubmit =
    (type === 'private'
      ? selectedUserIds.length === 1
      : type === 'group'
        ? title.trim().length > 0 && selectedUserIds.length > 0
        : title.trim().length > 0) && !createChat.isPending

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !createChat.isPending) onClose()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [createChat.isPending, onClose])

  const toggleUser = (userId: number) => {
    setSelectedUserIds((current) =>
      current.includes(userId) ? current.filter((id) => id !== userId) : [...current, userId],
    )
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit) return

    createChat.mutate(
      type === 'private'
        ? { type, member_ids: selectedUserIds }
        : {
            type,
            title: title.trim(),
            member_ids: type === 'group' ? selectedUserIds : [],
          },
      {
        onSuccess: (chat) => {
          onClose()
          navigate(`/channels/${chat.id}`)
        },
      },
    )
  }

  return (
    <div
      className="create-chat-overlay"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !createChat.isPending) onClose()
      }}
    >
      <section
        aria-labelledby="create-chat-title"
        aria-modal="true"
        className="create-chat-modal"
        role="dialog"
      >
        <header className="create-chat-header">
          <div>
            <p className="create-chat-eyebrow">НОВАЯ БЕСЕДА</p>
            <h2 id="create-chat-title">Создать чат</h2>
          </div>
          <button
            aria-label="Закрыть"
            className="create-chat-close"
            disabled={createChat.isPending}
            onClick={onClose}
            type="button"
          >
            <X size={20} />
          </button>
        </header>

        <form className="create-chat-form" onSubmit={handleSubmit}>
          <div aria-label="Тип чата" className="create-chat-type-list" role="group">
            {chatTypes.map(({ value, label, Icon }) => (
              <button
                aria-pressed={type === value}
                className={`create-chat-type${type === value ? ' create-chat-type--selected' : ''}`}
                key={value}
                onClick={() => {
                  setType(value)
                  setSelectedUserIds([])
                  createChat.reset()
                }}
                type="button"
              >
                <Icon size={17} />
                {label}
              </button>
            ))}
          </div>

          {(type === 'group' || type === 'channel') && (
            <label className="create-chat-field">
              <span>{type === 'channel' ? 'Название канала' : 'Название группы'}</span>
              <input
                autoFocus
                maxLength={150}
                onChange={(event) => setTitle(event.target.value)}
                placeholder={type === 'channel' ? 'Например, Новости' : 'Например, Друзья'}
                required
                value={title}
              />
            </label>
          )}

          {isUserSelectionRequired && (
            <fieldset className="create-chat-users">
              <legend>{type === 'private' ? 'Выберите собеседника' : 'Добавить участников'}</legend>
              {usersQuery.isPending ? (
                <p className="create-chat-state">Загрузка пользователей...</p>
              ) : usersQuery.isError ? (
                <div className="create-chat-user-error" role="alert">
                  <p>{usersQuery.error.message || 'Не удалось загрузить пользователей.'}</p>
                  <button type="button" onClick={() => void usersQuery.refetch()}>
                    Повторить
                  </button>
                </div>
              ) : usersQuery.data.length === 0 ? (
                <p className="create-chat-state">Нет пользователей для добавления.</p>
              ) : (
                <div className="create-chat-user-list">
                  {usersQuery.data.map((user) => (
                    <label
                      className={`create-chat-user${selectedUserIds.includes(user.id) ? ' create-chat-user--selected' : ''}`}
                      key={user.id}
                    >
                      <input
                        checked={selectedUserIds.includes(user.id)}
                        name={type === 'private' ? 'private-user' : undefined}
                        onChange={() => {
                          if (type === 'private') setSelectedUserIds([user.id])
                          else toggleUser(user.id)
                        }}
                        type={type === 'private' ? 'radio' : 'checkbox'}
                        value={user.id}
                      />
                      {user.avatar_url ? (
                        <img alt="" className="create-chat-avatar" src={user.avatar_url} />
                      ) : (
                        <span aria-hidden="true" className="create-chat-avatar-fallback">
                          {Array.from(user.display_name)[0]?.toLocaleUpperCase('ru-RU') ?? '?'}
                        </span>
                      )}
                      <span className="create-chat-user-copy">
                        <span>{user.display_name}</span>
                        <small>@{user.username}</small>
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </fieldset>
          )}

          {type === 'channel' && (
            <p className="create-chat-owner-note">Вы автоматически станете владельцем канала.</p>
          )}

          {createChat.isError && (
            <p className="create-chat-error" role="alert">
              {createChat.error.message || 'Не удалось создать чат.'}
            </p>
          )}

          <footer className="create-chat-actions">
            <button
              className="create-chat-cancel"
              disabled={createChat.isPending}
              onClick={onClose}
              type="button"
            >
              Отмена
            </button>
            <button className="create-chat-submit" disabled={!canSubmit} type="submit">
              {createChat.isPending ? 'Создание...' : 'Создать'}
            </button>
          </footer>
        </form>
      </section>
    </div>
  )
}

export default CreateChatModal
