import { useCallback, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { useMatch } from 'react-router-dom'
import './AppLayout.css'

interface AppLayoutProps {
  sidebar: ReactNode
  children: ReactNode
}

function useMediaQuery(query: string) {
  const subscribe = useCallback(
    (onChange: () => void) => {
      const mediaQuery = window.matchMedia(query)
      mediaQuery.addEventListener('change', onChange)
      return () => mediaQuery.removeEventListener('change', onChange)
    },
    [query],
  )
  const getSnapshot = useCallback(() => window.matchMedia(query).matches, [query])

  return useSyncExternalStore(subscribe, getSnapshot, () => false)
}

export default function AppLayout({ sidebar, children }: AppLayoutProps) {
  const isMobile = useMediaQuery('(max-width: 767px)')
  const isChatOpen = useMatch('/channels/:id') !== null

  return (
    <div
      className={[
        'app-layout',
        isMobile && 'app-layout--mobile',
        isChatOpen && 'app-layout--chat-open',
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {(!isMobile || !isChatOpen) && <div className="app-layout__sidebar">{sidebar}</div>}
      {(!isMobile || isChatOpen) && (
        <div className="app-layout__main">
          {isChatOpen ? children : <div className="app-layout__placeholder">Выберите канал</div>}
        </div>
      )}
    </div>
  )
}
