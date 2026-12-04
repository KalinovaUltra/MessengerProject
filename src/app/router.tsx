import { Navigate, Outlet, Route, Routes } from 'react-router-dom'
import AppLayout from './AppLayout'
import ChatPage from '../pages/ChatPage'
import ChannelsPage from '../pages/ChannelsPage'
import ProfilePage from '../pages/ProfilePage'

export default function AppRouter() {
  return (
    <Routes>
      <Route path="/" element={<Navigate to="/channels" replace />} />
      <Route
        element={
          <AppLayout sidebar={<ChannelsPage />}>
            <Outlet />
          </AppLayout>
        }
      >
        <Route path="/channels" element={null} />
        <Route path="/channels/:id" element={<ChatPage />} />
      </Route>
      <Route path="/profile" element={<ProfilePage />} />
    </Routes>
  )
}
