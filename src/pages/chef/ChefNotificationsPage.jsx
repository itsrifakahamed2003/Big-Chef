import { useNotifications } from '../../context/NotificationContext'
import ChefLayout from '../../components/common/ChefLayout'
import EmptyState from '../../components/common/EmptyState'
import { formatDateTime } from '../../utils/dateHelpers'

const TYPE_ICON = {
  new_order:    '🆕',
  order_edited: '✏️',
  order_ready:  '✅',
  item_oos:     '⚠️',
}

export default function ChefNotificationsPage() {
  const { notifications, markRead, markAllRead, unreadCount } = useNotifications()

  return (
    <ChefLayout>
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
                onClick={() => { if (!n.is_read) markRead(n.id) }}
                className={`bg-white rounded-2xl border px-4 py-3 cursor-pointer hover:shadow-sm transition-shadow
                  ${!n.is_read ? 'border-accent-200 bg-orange-50' : 'border-gray-100'}`}
              >
                <div className="flex items-start gap-3">
                  <span className="text-xl mt-0.5 shrink-0">
                    {TYPE_ICON[n.type] ?? '🔔'}
                  </span>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm text-gray-800">{n.message}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{formatDateTime(n.created_at)}</p>
                  </div>
                  {!n.is_read && (
                    <span className="w-2 h-2 rounded-full bg-accent-500 mt-1.5 shrink-0" />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </ChefLayout>
  )
}
