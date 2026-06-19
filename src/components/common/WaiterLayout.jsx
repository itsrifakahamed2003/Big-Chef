import { useEffect } from 'react'
import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useNotifications } from '../../context/NotificationContext'
import { useOfflineQueue } from '../../context/OfflineQueueContext'
import { useToast } from '../../context/ToastContext'
import ConnectionBanner from './ConnectionBanner'

export default function WaiterLayout({ children }) {
  const { signOut, profile } = useAuth()
  const { unreadCount } = useNotifications()
  const { queuedCount } = useOfflineQueue()
  const toast = useToast()
  const navigate = useNavigate()

  useEffect(() => {
    const onSynced  = () => toast.success('Queued order synced successfully')
    const onFailed  = () => toast.error('A queued order failed after 5 retries')
    const onNotif   = (e) => {
      const n = e.detail
      if (n.type === 'order_ready')   toast.success('Order is ready to serve!')
      if (n.type === 'item_oos')      toast.warning('A menu item just went out of stock')
      if (n.type === 'order_edited')  toast.info('An order was updated')
    }
    window.addEventListener('offline-order-synced', onSynced)
    window.addEventListener('offline-order-failed', onFailed)
    window.addEventListener('new-notification',     onNotif)
    return () => {
      window.removeEventListener('offline-order-synced', onSynced)
      window.removeEventListener('offline-order-failed', onFailed)
      window.removeEventListener('new-notification',     onNotif)
    }
  }, [toast])

  return (
    <div className="min-h-screen bg-gray-50 flex flex-col">
      <ConnectionBanner queuedCount={queuedCount} />

      {/* Top bar */}
      <header className="bg-white border-b border-gray-100 px-4 py-3 flex items-center justify-between sticky top-0 z-40">
        <div className="flex items-center gap-2">
          <span className="text-xl font-bold text-accent-600">Big Chef</span>
          <span className="text-xs text-gray-400 font-medium">Waiter</span>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-gray-600 hidden sm:block">{profile?.full_name ?? profile?.email}</span>
          <button
            onClick={() => navigate('/waiter/notifications')}
            className="relative p-2 rounded-lg text-gray-500 hover:bg-gray-100"
          >
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
            {unreadCount > 0 && (
              <span className="absolute top-1 right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
          <button onClick={signOut} className="p-2 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100">
            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
            </svg>
          </button>
        </div>
      </header>

      {/* Main content */}
      <main className="flex-1 pb-20">{children}</main>

      {/* Bottom nav */}
      <nav className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 z-40 flex">
        {[
          { to: '/waiter', label: 'Orders', icon: (
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
            </svg>
          )},
          { to: '/waiter/new', label: 'New Order', icon: (
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
            </svg>
          ), primary: true },
          { to: '/waiter/notifications', label: 'Alerts', icon: (
            <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
            </svg>
          ), badge: unreadCount },
        ].map(item => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/waiter'}
            className={({ isActive }) =>
              `flex-1 flex flex-col items-center justify-center py-2 gap-0.5 transition-colors relative tap-target
              ${item.primary ? (isActive ? 'text-accent-600' : 'text-accent-500') : (isActive ? 'text-accent-600' : 'text-gray-400')}`
            }
          >
            <span className="relative">
              {item.icon}
              {item.badge > 0 && (
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 text-white text-[10px] font-bold rounded-full flex items-center justify-center">
                  {item.badge > 9 ? '9+' : item.badge}
                </span>
              )}
            </span>
            <span className="text-[10px] font-medium">{item.label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
