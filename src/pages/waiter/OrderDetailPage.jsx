import { useParams, useNavigate } from 'react-router-dom'
import { useState } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useOrderDetail } from '../../hooks/useOrders'
import { useToast } from '../../context/ToastContext'
import { supabase } from '../../lib/supabaseClient'
import WaiterLayout from '../../components/common/WaiterLayout'
import OrderStatusBadge from '../../components/common/OrderStatusBadge'
import ConfirmDialog from '../../components/common/ConfirmDialog'
import { InlineLoader } from '../../components/common/LoadingSpinner'
import { formatCurrency } from '../../utils/formatCurrency'
import { formatDateTime } from '../../utils/dateHelpers'

export default function OrderDetailPage() {
  const { id } = useParams()
  const { profile } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()
  const { order, loading } = useOrderDetail(id)

  const [servingConfirm, setServingConfirm]   = useState(false)
  const [cancelConfirm, setCancelConfirm]     = useState(false)
  const [cancelReason, setCancelReason]       = useState('')
  const [working, setWorking]                 = useState(false)

  const markServed = async () => {
    setWorking(true)
    const { error } = await supabase
      .from('orders')
      .update({ status: 'served' })
      .eq('id', id)
      .eq('status', 'ready')
    if (error) { toast.error('Failed to mark served'); setWorking(false); return }
    await supabase.from('order_history').insert({
      order_id: id, changed_by: profile.id,
      action: 'mark_served', old_status: 'ready', new_status: 'served',
    })
    toast.success('Order marked as served')
    setServingConfirm(false)
    setWorking(false)
  }

  const cancelOrder = async () => {
    setWorking(true)
    const { error } = await supabase
      .from('orders')
      .update({ status: 'cancelled', cancel_reason: cancelReason || null })
      .eq('id', id)
      .not('status', 'in', '(paid,completed,cancelled)')
    if (error) { toast.error('Failed to cancel order'); setWorking(false); return }
    await supabase.from('audit_logs').insert({
      user_id: profile.id, action: 'cancel',
      entity_type: 'order', entity_id: id,
      new_value: { reason: cancelReason },
    })
    toast.info('Order cancelled')
    setCancelConfirm(false)
    navigate('/waiter')
  }

  if (loading) return <WaiterLayout><InlineLoader /></WaiterLayout>
  if (!order)  return <WaiterLayout><p className="p-6 text-gray-500">Order not found.</p></WaiterLayout>

  const subtotal   = order.order_items?.reduce((s, i) => s + i.unit_price * i.quantity, 0) ?? 0
  const canServe   = order.status === 'ready'
  const canEdit    = order.status === 'pending'
  const canCancel  = !['paid','completed','cancelled'].includes(order.status)

  return (
    <WaiterLayout>
      <div className="px-4 pt-4 max-w-lg mx-auto">

        {/* Back + header */}
        <button onClick={() => navigate('/waiter')} className="flex items-center gap-1 text-sm text-gray-500 mb-4 hover:text-gray-700">
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>

        <div className="flex items-center justify-between mb-4">
          <div>
            <h1 className="text-lg font-bold text-gray-900">
              {order.order_type === 'dine_in' ? `Table ${order.tables?.table_number ?? order.table_id}` : `Token ${order.token_number}`}
            </h1>
            <p className="text-xs text-gray-400 mt-0.5">{formatDateTime(order.created_at)}</p>
          </div>
          <OrderStatusBadge status={order.status} size="lg" />
        </div>

        {order.customer_name && (
          <p className="text-sm text-gray-600 mb-3">Customer: <span className="font-medium">{order.customer_name}</span></p>
        )}

        {/* Items */}
        <div className="bg-white rounded-2xl border border-gray-100 mb-4 overflow-hidden">
          {order.order_items?.map(item => (
            <div key={item.id} className="flex items-center justify-between px-4 py-3 border-b border-gray-50 last:border-0">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${item.is_ready ? 'bg-green-100' : 'bg-gray-100'}`}>
                  {item.is_ready
                    ? <svg className="w-3.5 h-3.5 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" /></svg>
                    : <span className="text-[10px] text-gray-500 font-bold">{item.quantity}</span>
                  }
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium text-gray-800 truncate">{item.menu_items?.name}</p>
                  {item.kitchen_note && <p className="text-xs text-gray-400 truncate">{item.kitchen_note}</p>}
                </div>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-semibold text-gray-900">{formatCurrency(item.unit_price * item.quantity)}</p>
                <p className="text-xs text-gray-400">{item.quantity} × {formatCurrency(item.unit_price)}</p>
              </div>
            </div>
          ))}
          <div className="flex justify-between px-4 py-3 bg-gray-50">
            <span className="text-sm font-semibold text-gray-700">Subtotal</span>
            <span className="text-sm font-bold text-gray-900">{formatCurrency(subtotal)}</span>
          </div>
        </div>

        {order.notes && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-4">
            <p className="text-xs font-medium text-amber-700">Notes</p>
            <p className="text-sm text-amber-800 mt-0.5">{order.notes}</p>
          </div>
        )}

        {/* Actions */}
        <div className="space-y-2 pb-6">
          {canServe && (
            <button
              onClick={() => setServingConfirm(true)}
              className="w-full py-3 bg-green-500 hover:bg-green-600 text-white font-semibold rounded-xl transition-colors tap-target"
            >
              Mark as Served
            </button>
          )}
          {canEdit && (
            <button
              onClick={() => navigate(`/waiter/order/${id}/edit`)}
              className="w-full py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 font-semibold rounded-xl transition-colors tap-target"
            >
              Edit Order
            </button>
          )}
          {canCancel && (
            <button
              onClick={() => setCancelConfirm(true)}
              className="w-full py-3 border border-red-200 text-red-500 hover:bg-red-50 font-semibold rounded-xl transition-colors tap-target"
            >
              Cancel Order
            </button>
          )}
        </div>
      </div>

      <ConfirmDialog
        open={servingConfirm}
        title="Mark as Served?"
        message="Confirm that this order has been delivered to the customer."
        confirmLabel="Mark Served"
        onConfirm={markServed}
        onCancel={() => setServingConfirm(false)}
      />

      <ConfirmDialog
        open={cancelConfirm}
        title="Cancel Order?"
        message={
          <div className="space-y-2">
            <p>This cannot be undone.</p>
            <input
              type="text"
              placeholder="Reason (optional)"
              value={cancelReason}
              onChange={e => setCancelReason(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
              onClick={e => e.stopPropagation()}
            />
          </div>
        }
        confirmLabel="Cancel Order"
        onConfirm={cancelOrder}
        onCancel={() => setCancelConfirm(false)}
        danger
      />
    </WaiterLayout>
  )
}
