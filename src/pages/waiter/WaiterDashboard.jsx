import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useWaiterOrders } from '../../hooks/useOrders'
import WaiterLayout from '../../components/common/WaiterLayout'
import OrderStatusBadge from '../../components/common/OrderStatusBadge'
import { InlineLoader } from '../../components/common/LoadingSpinner'
import EmptyState from '../../components/common/EmptyState'
import { formatCurrency } from '../../utils/formatCurrency'
import { formatTime } from '../../utils/dateHelpers'

export default function WaiterDashboard() {
  const { profile } = useAuth()
  const { orders, loading } = useWaiterOrders(profile?.id)
  const navigate = useNavigate()

  const active = orders.filter(o => ['pending','cooking','ready'].includes(o.status))
  const served  = orders.filter(o => o.status === 'served')

  return (
    <WaiterLayout>
      <div className="px-4 pt-4">
        <h1 className="text-lg font-bold text-gray-900 mb-4">Active Orders</h1>

        {loading ? (
          <InlineLoader />
        ) : active.length === 0 && served.length === 0 ? (
          <EmptyState
            icon="🍽️"
            title="No active orders"
            message="Tap New Order to get started"
            action={{ label: 'New Order', onClick: () => navigate('/waiter/new') }}
          />
        ) : (
          <div className="space-y-3">
            {active.length > 0 && (
              <>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">In Progress</p>
                {active.map(order => (
                  <OrderCard key={order.id} order={order} onClick={() => navigate(`/waiter/order/${order.id}`)} />
                ))}
              </>
            )}
            {served.length > 0 && (
              <>
                <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mt-4">Served — Awaiting Bill</p>
                {served.map(order => (
                  <OrderCard key={order.id} order={order} onClick={() => navigate(`/waiter/order/${order.id}`)} />
                ))}
              </>
            )}
          </div>
        )}
      </div>
    </WaiterLayout>
  )
}

function OrderCard({ order, onClick }) {
  const itemCount = order.order_items?.reduce((s, i) => s + i.quantity, 0) ?? 0
  const subtotal  = order.order_items?.reduce((s, i) => s + i.unit_price * i.quantity, 0) ?? 0

  return (
    <button
      onClick={onClick}
      className="w-full text-left bg-white rounded-2xl border border-gray-100 shadow-sm p-4 hover:shadow-md transition-shadow active:scale-[0.99]"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1">
            <span className="font-semibold text-gray-900">
              {order.order_type === 'dine_in' ? `Table ${order.tables?.table_number ?? order.table_id}` : `Token ${order.token_number}`}
            </span>
            <OrderStatusBadge status={order.status} />
          </div>
          <p className="text-sm text-gray-500 truncate">
            {order.order_items?.slice(0, 2).map(i => i.menu_items?.name).join(', ')}
            {(order.order_items?.length ?? 0) > 2 && ` +${order.order_items.length - 2} more`}
          </p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-sm font-semibold text-gray-900">{formatCurrency(subtotal)}</p>
          <p className="text-xs text-gray-400">{itemCount} item{itemCount !== 1 ? 's' : ''} · {formatTime(order.created_at)}</p>
        </div>
      </div>
      {order.status === 'ready' && (
        <div className="mt-2 py-1.5 px-3 bg-green-50 border border-green-200 rounded-lg text-xs font-medium text-green-700 text-center">
          Ready to serve!
        </div>
      )}
    </button>
  )
}
