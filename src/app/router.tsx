import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import type { ReactNode } from 'react'
import { useAuthStore } from '../shared/auth/authStore'
import AppLayout from './AppLayout'
import ChatPage from '../pages/ChatPage'
import ChannelsPage from '../pages/ChannelsPage'
import LoginPage from '../pages/LoginPage'
import ProfilePage from '../pages/ProfilePage'

function RequireAuth({ children }: { children: ReactNode }) {
  const user = useAuthStore((state) => state.user)
  const location = useLocation()

  if (!user) {
    return <Navigate to="/login" replace state={{ from: location }} />
  }
  return children
}

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/"
        element={
          <RequireAuth>
            <Navigate to="/channels" replace />
          </RequireAuth>
        }
      />
      <Route
        element={
          <RequireAuth>
            <AppLayout sidebar={<ChannelsPage />}>
              <Outlet />
            </AppLayout>
          </RequireAuth>
        }
      >
        <Route path="/channels" element={null} />
        <Route path="/channels/:id" element={<ChatPage />} />
      </Route>
      <Route
        path="/profile"
        element={
          <RequireAuth>
            <ProfilePage />
          </RequireAuth>
        }
      />
    </Routes>
  )
}
