import { useNavigate } from 'react-router-dom'
import { useNotifications } from '../../context/NotificationContext'
import WaiterLayout from '../../components/common/WaiterLayout'
import EmptyState from '../../components/common/EmptyState'
import { formatDateTime } from '../../utils/dateHelpers'

export default function WaiterNotificationsPage() {
  const { notifications, markRead, markAllRead, unreadCount } = useNotifications()
  const navigate = useNavigate()

  return (
    <WaiterLayout>
      <div className="px-4 pt-4">
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-lg font-bold text-gray-900">Notifications</h1>
          {unreadCount > 0 && (
            <button onClick={markAllRead} className="text-sm text-accent-600 font-medium hover:underline">
              Mark all read
            </button>
          )}
        </div>

        {notifications.length === 0 ? (
          <EmptyState icon="🔔" title="No notifications" message="You're all caught up!" />
        ) : (
          <div className="space-y-2">
            {notifications.map(n => (
              <div
                key={n.id}
                onClick={() => {
                  if (!n.is_read) markRead(n.id)
                  if (n.order_id) navigate(`/waiter/order/${n.order_id}`)
                }}
                className={`bg-white rounded-2xl border px-4 py-3 cursor-pointer hover:shadow-sm transition-shadow ${!n.is_read ? 'border-accent-200 bg-orange-50' : 'border-gray-100'}`}
              >
                <div className="flex items-start gap-3">
                  <span className="text-xl mt-0.5">
                    {n.type === 'order_ready' ? '✅' : n.type === 'item_oos' ? '⚠️' : '🔔'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-800">{n.message}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{formatDateTime(n.created_at)}</p>
                  </div>
                  {!n.is_read && <span className="w-2 h-2 rounded-full bg-accent-500 mt-1.5 shrink-0" />}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </WaiterLayout>
  )
}
