import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './index.css'
import AppRouter from './app/router'
import RealtimeSync from './shared/auth/RealtimeSync'

const queryClient = new QueryClient()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <QueryClientProvider client={queryClient}>
        <RealtimeSync />
        <AppRouter />
      </QueryClientProvider>
    </BrowserRouter>
  </StrictMode>,
)
