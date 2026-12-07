import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Send } from 'lucide-react'
import { useChannels, useMe } from '../shared/api/hooks'
import LogoutButton from '../shared/auth/LogoutButton'
import type { ChannelListItem } from '../shared/api/types'
import './ChannelsPage.css'

const avatarColors = ['#4f8df7', '#9c6ade', '#ed7d65', '#25a88a', '#d69c36']

function formatMessageTime(value: string | null): string {
  if (!value) return 'Нет сообщений'

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return 'Время неизвестно'

  const today = new Date()
  if (date.toDateString() === today.toDateString()) {
    return date.toLocaleTimeString('ru-RU', {
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  return date.toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'short',
  })
}

interface AvatarProps {
  className: string
  name: string
  src?: string | null
}

function Avatar({ className, name, src }: AvatarProps) {
  const [imageFailed, setImageFailed] = useState(false)
  const initial = Array.from(name.trim())[0]?.toLocaleUpperCase('ru-RU') || '?'

  if (src && !imageFailed) {
    return (
      <img
        className={`${className} avatar-image`}
        src={src}
        alt=""
        onError={() => setImageFailed(true)}
      />
    )
  }

  return (
    <span className={`${className} avatar-fallback`} aria-hidden="true">
      {initial}
    </span>
  )
}

function ChannelSkeleton() {
  return (
    <div className="channel-skeleton-list" role="status" aria-label="Загрузка каналов">
      {Array.from({ length: 6 }, (_, index) => (
        <div className="channel-skeleton" key={index}>
          <span className="skeleton-avatar" />
          <span className="skeleton-copy">
            <span className="skeleton-line skeleton-title" />
            <span className="skeleton-line skeleton-description" />
          </span>
          <span className="skeleton-line skeleton-time" />
        </div>
      ))}
    </div>
  )
}

function ChannelRow({
  channel,
  index,
}: {
  channel: ChannelListItem
  index: number
}) {
  return (
    <Link
      className="channel-row"
      to={`/channels/${channel.id}`}
      aria-label={`Открыть канал ${channel.title}`}
    >
      <Avatar
        className="channel-avatar"
        name={channel.title}
        src={channel.avatar_url}
      />
      <span
        className="channel-avatar-color"
        style={{ backgroundColor: avatarColors[index % avatarColors.length] }}
      />
      <span className="channel-copy">
        <span className="channel-name">{channel.title}</span>
        <span className="channel-description">
          {channel.description || 'Пока нет описания'}
        </span>
      </span>
      <span className="channel-time">
        {formatMessageTime(channel.latest_message_at)}
      </span>
    </Link>
  )
}

function ChannelsPage() {
  const channelsQuery = useChannels()
  const { data: user } = useMe()
  const profileName = user?.display_name || user?.username || 'Профиль'

  return (
    <main className="channels-page">
      <header className="channels-header">
        <Link className="channels-brand" to="/channels">
          <span className="brand-icon" aria-hidden="true">
            <Send size={19} strokeWidth={2.2} />
          </span>
          <span>Telegram</span>
        </Link>
        <div className="channels-header-actions">
          <Link
            className="profile-link"
            to="/profile"
            aria-label="Открыть профиль"
            title={profileName}
          >
            <Avatar
              className="profile-avatar"
              name={profileName}
              src={user?.avatar_url}
            />
          </Link>
          <LogoutButton />
        </div>
      </header>

      <section className="channels-content" aria-labelledby="channels-title">
        <div className="channels-heading">
          <div>
            <p className="eyebrow">ВАШИ БЕСЕДЫ</p>
            <h1 id="channels-title">Каналы</h1>
          </div>
          {channelsQuery.data && (
            <span className="channel-count">{channelsQuery.data.length}</span>
          )}
        </div>

        {channelsQuery.isPending ? (
          <ChannelSkeleton />
        ) : channelsQuery.isError ? (
          <div className="channels-state channels-error" role="alert">
            <p>{channelsQuery.error.message || 'Не удалось загрузить каналы.'}</p>
            <button
              className="retry-button"
              onClick={() => void channelsQuery.refetch()}
              type="button"
            >
              Попробовать снова
            </button>
          </div>
        ) : channelsQuery.data.length === 0 ? (
          <div className="channels-state channels-empty">
            <span className="empty-icon" aria-hidden="true">
              <Send size={23} />
            </span>
            <h2>Пока нет каналов</h2>
            <p>Когда появятся каналы, они будут отображаться здесь.</p>
          </div>
        ) : (
          <nav className="channels-list" aria-label="Список каналов">
            {channelsQuery.data.map((channel, index) => (
              <ChannelRow
                channel={channel}
                index={index}
                key={channel.id}
              />
            ))}
          </nav>
        )}
      </section>
    </main>
  )
}

export default ChannelsPage
