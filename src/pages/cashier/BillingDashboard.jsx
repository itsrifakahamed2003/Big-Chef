import { useState, useEffect, useCallback } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../../lib/supabaseClient'
import CashierLayout from '../../components/common/CashierLayout'
import { formatCurrency } from '../../utils/formatCurrency'
import { formatTime } from '../../utils/dateHelpers'
import { InlineLoader } from '../../components/common/LoadingSpinner'
import EmptyState from '../../components/common/EmptyState'

export default function BillingDashboard() {
  const navigate = useNavigate()
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchOrders = useCallback(async () => {
    const { data } = await supabase
      .from('orders')
      .select('*, tables(table_number), order_items(id, quantity, unit_price, menu_items(name))')
      .eq('status', 'served')
      .order('updated_at', { ascending: true })
    setOrders(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchOrders()
    const channel = supabase.channel('cashier_billing_dash')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, fetchOrders)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [fetchOrders])

  return (
    <CashierLayout>
      <div className="max-w-3xl">
        <div className="mb-6">
          <h1 className="text-xl font-bold text-gray-900">Awaiting Billing</h1>
          <p className="text-sm text-gray-500 mt-1">Orders served and ready to be billed. Updates live.</p>
        </div>

        {loading ? (
          <InlineLoader />
        ) : orders.length === 0 ? (
          <EmptyState
            icon="✅"
            title="All clear!"
            message="No orders waiting to be billed right now."
          />
        ) : (
          <div className="space-y-3">
            {orders.map(order => (
              <OrderCard
                key={order.id}
                order={order}
                onBill={() => navigate(`/cashier/order/${order.id}/bill`)}
              />
            ))}
          </div>
        )}
      </div>
    </CashierLayout>
  )
}

function OrderCard({ order, onBill }) {
  const subtotal   = order.order_items?.reduce((s, i) => s + Number(i.unit_price) * i.quantity, 0) ?? 0
  const itemCount  = order.order_items?.reduce((s, i) => s + i.quantity, 0) ?? 0
  const label      = order.order_type === 'dine_in'
    ? `Table ${order.tables?.table_number ?? order.table_id}`
    : `Token ${order.token_number}`
  const preview    = order.order_items?.slice(0, 2).map(i => i.menu_items?.name).filter(Boolean).join(', ')
  const extra      = (order.order_items?.length ?? 0) > 2 ? ` +${order.order_items.length - 2} more` : ''

  return (
    <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-4 flex items-center gap-4">
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-gray-900">{label}</p>
        {order.customer_name && (
          <p className="text-xs text-gray-400 mt-0.5">{order.customer_name}</p>
        )}
        <p className="text-sm text-gray-500 mt-0.5 truncate">{preview}{extra}</p>
        <p className="text-xs text-gray-400 mt-1">
          {itemCount} item{itemCount !== 1 ? 's' : ''} · served {formatTime(order.updated_at)}
        </p>
      </div>
      <div className="text-right shrink-0">
        <p className="text-lg font-bold text-gray-900 mb-2">{formatCurrency(subtotal)}</p>
        <button
          onClick={onBill}
          className="px-4 py-2 bg-accent-500 hover:bg-accent-600 text-white text-sm font-semibold rounded-xl transition-colors"
        >
          Generate Bill
        </button>
      </div>
    </div>
  )
}
