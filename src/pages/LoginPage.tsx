import { useState } from 'react'
import type { FormEvent } from 'react'
import { Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useLogin } from '../shared/api/hooks'
import { useAuthStore } from '../shared/auth/authStore'
import './LoginPage.css'

function LoginPage() {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const login = useLogin()
  const user = useAuthStore((state) => state.user)
  const location = useLocation()
  const navigate = useNavigate()
  const redirectTo =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname ??
    '/channels'

  if (user) {
    return <Navigate to={redirectTo} replace />
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    login.mutate(
      { username: username.trim(), password },
      {
        onSuccess: () => {
          navigate(redirectTo, { replace: true })
        },
      },
    )
  }

  return (
    <main className="login-page">
      <form className="login-card" onSubmit={handleSubmit}>
        <div className="login-brand-mark" aria-hidden="true">
          T
        </div>
        <h1>Вход в TG Chat</h1>
        <p className="login-description">Выберите аккаунт и войдите в чат</p>

        <label className="login-field">
          <span>Имя пользователя</span>
          <input
            autoComplete="username"
            autoFocus
            onChange={(event) => setUsername(event.target.value)}
            placeholder="alice, bob или charlie"
            required
            value={username}
          />
        </label>

        <label className="login-field">
          <span>Пароль</span>
          <input
            autoComplete="current-password"
            onChange={(event) => setPassword(event.target.value)}
            required
            type="password"
            value={password}
          />
        </label>

        <p className="login-hint">Для тестовых аккаунтов пароль: 123</p>

        {login.isError && (
          <p className="login-error" role="alert">
            {login.error.message || 'Не удалось войти'}
          </p>
        )}

        <button
          className="login-submit"
          disabled={!username.trim() || !password || login.isPending}
          type="submit"
        >
          {login.isPending ? 'Вход...' : 'Войти'}
        </button>
      </form>
    </main>
  )
}

export default LoginPage
