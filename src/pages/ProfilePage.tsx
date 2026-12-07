import { useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Camera, Check, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useMe, useUpdateMe } from '../shared/api/hooks'
import LogoutButton from '../shared/auth/LogoutButton'
import type { User } from '../shared/api/types'
import './ProfilePage.css'

function ProfilePage() {
  const meQuery = useMe()

  return (
    <main className="profile-page">
      <header className="profile-header">
        <Link className="profile-back-link" to="/channels" aria-label="Назад к каналам">
          <ArrowLeft size={20} />
          <span>Назад</span>
        </Link>
        <span className="profile-header-title">Профиль</span>
        <div className="profile-header-actions">
          <LogoutButton />
        </div>
      </header>

      {meQuery.isPending ? (
        <section className="profile-card profile-loading" role="status">
          <span className="profile-loading-avatar" />
          <span className="profile-loading-line" />
          <span className="profile-loading-line profile-loading-line-short" />
          <span className="profile-loading-field" />
          <span className="profile-loading-field" />
        </section>
      ) : meQuery.isError ? (
        <section className="profile-card profile-state" role="alert">
          <p>{meQuery.error.message || 'Не удалось загрузить профиль.'}</p>
          <button type="button" onClick={() => void meQuery.refetch()}>
            Повторить
          </button>
        </section>
      ) : meQuery.data ? (
        <ProfileForm key={meQuery.data.id} user={meQuery.data} />
      ) : null}
    </main>
  )
}

function ProfileForm({ user }: { user: User }) {
  const updateMe = useUpdateMe()
  const [displayName, setDisplayName] = useState(user.display_name)
  const [bio, setBio] = useState(user.bio ?? '')
  const [avatarUrl, setAvatarUrl] = useState(user.avatar_url ?? '')
  const [saved, setSaved] = useState(false)
  const hasChanges =
    displayName !== user.display_name ||
    bio !== (user.bio ?? '') ||
    avatarUrl !== (user.avatar_url ?? '')
  const canSave = hasChanges && displayName.trim().length > 0

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setSaved(false)

    updateMe.mutate(
      {
        display_name: displayName.trim(),
        bio,
        avatar_url: avatarUrl.trim() || null,
      },
      {
        onSuccess: () => setSaved(true),
      },
    )
  }

  const avatarInitial = Array.from(displayName.trim())[0]?.toLocaleUpperCase('ru-RU') || '?'

  return (
    <form className="profile-card" onSubmit={handleSubmit}>
      <div className="profile-intro">
        <div className="profile-avatar-wrap">
          {avatarUrl ? (
            <img
              className="profile-avatar-preview"
              src={avatarUrl}
              alt=""
              onError={(event) => {
                event.currentTarget.hidden = true
              }}
              onLoad={(event) => {
                event.currentTarget.hidden = false
              }}
            />
          ) : null}
          <span className="profile-avatar-placeholder" aria-hidden="true">
            {avatarUrl ? <UserRound size={32} /> : avatarInitial}
          </span>
          <span className="profile-avatar-camera" aria-hidden="true">
            <Camera size={15} />
          </span>
        </div>
        <div className="profile-intro-copy">
          <h1>Ваш профиль</h1>
          <p>Настройте, как вас видят другие</p>
        </div>
      </div>

      <label className="profile-field">
        <span>Имя пользователя</span>
        <span className="profile-username-wrap">
          <span aria-hidden="true">@</span>
          <input value={user.username} readOnly aria-readonly="true" />
        </span>
        <span className="profile-field-hint">Имя пользователя нельзя изменить</span>
      </label>

      <label className="profile-field">
        <span>Отображаемое имя</span>
        <input
          autoComplete="name"
          maxLength={100}
          onChange={(event) => {
            setDisplayName(event.target.value)
            setSaved(false)
          }}
          required
          value={displayName}
        />
      </label>

      <label className="profile-field">
        <span>О себе</span>
        <textarea
          maxLength={500}
          onChange={(event) => {
            setBio(event.target.value)
            setSaved(false)
          }}
          placeholder="Расскажите немного о себе"
          rows={4}
          value={bio}
        />
        <span className="profile-field-hint profile-bio-count">{bio.length}/500</span>
      </label>

      <label className="profile-field">
        <span>Ссылка на аватар</span>
        <input
          autoComplete="url"
          onChange={(event) => {
            setAvatarUrl(event.target.value)
            setSaved(false)
          }}
          placeholder="https://example.com/avatar.jpg"
          type="url"
          value={avatarUrl}
        />
      </label>

      {updateMe.isError && (
        <p className="profile-form-error" role="alert">
          {updateMe.error.message || 'Не удалось сохранить профиль.'}
        </p>
      )}

      {saved && (
        <p className="profile-form-success" role="status">
          <Check size={16} />
          Изменения сохранены
        </p>
      )}

      <button
        className="profile-save-button"
        disabled={!canSave || updateMe.isPending}
        type="submit"
      >
        {updateMe.isPending ? 'Сохранение...' : 'Сохранить'}
      </button>
    </form>
  )
}

export default ProfilePage
