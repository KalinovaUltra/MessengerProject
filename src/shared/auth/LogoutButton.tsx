import { useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { useAuthStore } from './authStore'
import './LogoutButton.css'

export default function LogoutButton() {
  const logout = useAuthStore((state) => state.logout)
  const queryClient = useQueryClient()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    queryClient.clear()
    navigate('/login', { replace: true })
  }

  return (
    <button className="logout-button" onClick={handleLogout} type="button">
      Выйти
    </button>
  )
}
