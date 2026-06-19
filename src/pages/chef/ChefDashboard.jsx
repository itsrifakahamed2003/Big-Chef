import { useState, useEffect } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { useKitchenOrders } from '../../hooks/useKitchenOrders'
import { supabase } from '../../lib/supabaseClient'
import ChefLayout from '../../components/common/ChefLayout'
import EmptyState from '../../components/common/EmptyState'
import { InlineLoader } from '../../components/common/LoadingSpinner'

const STATUS_TABS = [
  { key: 'pending', label: 'Pending', dot: 'bg-gray-400',  activeBorder: 'border-gray-400',  activeBg: 'bg-gray-100',  activeText: 'text-gray-700' },
  { key: 'cooking', label: 'Cooking', dot: 'bg-amber-500', activeBorder: 'border-amber-500', activeBg: 'bg-amber-100', activeText: 'text-amber-700' },
  { key: 'ready',   label: 'Ready',   dot: 'bg-green-500', activeBorder: 'border-green-500', activeBg: 'bg-green-100', activeText: 'text-green-700' },
]

function timeElapsed(dateStr) {
  const diff = Math.floor((Date.now() - new Date(dateStr)) / 1000)
  if (diff < 60) return `${diff}s ago`
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`
  return `${Math.floor(diff / 3600)}h ${Math.floor((diff % 3600) / 60)}m ago`
}

export default function ChefDashboard() {
  const { profile } = useAuth()
  const toast = useToast()
  const { orders, loading } = useKitchenOrders()
  const [activeTab, setActiveTab] = useState('pending')
  const [tick, setTick] = useState(0)
  const [actioning, setActioning] = useState(null)

  // Refresh elapsed timestamps every 30s
  useEffect(() => {
    const t = setInterval(() => setTick(n => n + 1), 30000)
    return () => clearInterval(t)
  }, [])

  // Suppress unused warning — tick is a dependency for time display refresh
  void tick

  const startCooking = async (orderId) => {
    setActioning(orderId)
    try {
      const { error } = await supabase
        .from('orders')
        .update({ status: 'cooking' })
        .eq('id', orderId)
        .eq('status', 'pending')
      if (error) throw error
      await supabase.from('audit_logs').insert({
        user_id: profile.id,
        action: 'order_update',
        entity_type: 'order',
        entity_id: orderId,
        new_value: { status: 'cooking' },
      })
    } catch (err) {
      toast.error(err.message ?? 'Failed to start cooking')
    } finally {
      setActioning(null)
    }
  }

  const tickItem = async (itemId, orderId) => {
    const key = `${orderId}-${itemId}`
    setActioning(key)
    try {
      const { error } = await supabase
        .from('order_items')
        .update({ is_ready: true })
        .eq('id', itemId)
      if (error) throw error
      // DB trigger check_order_ready promotes order to 'ready' + notifies waiter when all done
    } catch (err) {
      toast.error(err.message ?? 'Failed to mark item ready')
    } finally {
      setActioning(null)
    }
  }

  if (loading) {
    return <ChefLayout><InlineLoader /></ChefLayout>
  }

  const counts = {
    pending: orders.filter(o => o.status === 'pending').length,
    cooking: orders.filter(o => o.status === 'cooking').length,
    ready:   orders.filter(o => o.status === 'ready').length,
  }
  const displayed = orders.filter(o => o.status === activeTab)

  return (
    <ChefLayout>
      <div className="flex flex-col h-[calc(100vh-8rem)]">

        {/* Status tabs */}
        <div className="bg-white border-b border-gray-100 px-4 pt-3 flex gap-1 overflow-x-auto">
          {STATUS_TABS.map(tab => {
            const count = counts[tab.key]
            const active = activeTab === tab.key
            return (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                className={`shrink-0 flex items-center gap-1.5 px-4 py-2.5 text-sm font-semibold rounded-t-lg border-b-2 transition-colors
                  ${active
                    ? `${tab.activeBorder} ${tab.activeText} bg-white`
                    : 'border-transparent text-gray-400 hover:text-gray-600 hover:bg-gray-50'
                  }`}
              >
                <span className={`w-2 h-2 rounded-full ${tab.dot}`} />
                {tab.label}
                {count > 0 && (
                  <span className={`min-w-[1.25rem] h-5 rounded-full text-[10px] font-bold flex items-center justify-center px-1
                    ${active ? tab.activeBg + ' ' + tab.activeText : 'bg-gray-100 text-gray-500'}`}
                  >
                    {count}
                  </span>
                )}
              </button>
            )
          })}
        </div>

        {/* Cards */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
          {displayed.length === 0 ? (
            <EmptyState
              icon={activeTab === 'pending' ? '⏳' : activeTab === 'cooking' ? '🍳' : '✅'}
              title={`No ${activeTab} orders`}
              message={
                activeTab === 'pending' ? 'No new orders waiting.' :
                activeTab === 'cooking' ? 'Nothing on the stove right now.' :
                'No orders ready for pickup yet.'
              }
            />
          ) : (
            displayed.map(order => (
              <OrderCard
                key={order.id}
                order={order}
                actioning={actioning}
                onStartCooking={startCooking}
                onTickItem={tickItem}
              />
            ))
          )}
        </div>
      </div>
    </ChefLayout>
  )
}

function OrderCard({ order, actioning, onStartCooking, onTickItem }) {
  const items = order.order_items ?? []
  const readyCount = items.filter(i => i.is_ready).length
  const totalCount = items.length

  const header = order.order_type === 'dine_in'
    ? `Table ${order.tables?.table_number ?? '?'}`
    : `Token ${order.token_number}`

  const isActioningOrder = actioning === order.id

  const cardBorder = order.status === 'cooking' ? 'border-amber-200'
    : order.status === 'ready' ? 'border-green-200'
    : 'border-gray-100'

  const headerBg = order.status === 'cooking' ? 'bg-amber-50'
    : order.status === 'ready' ? 'bg-green-50'
    : 'bg-gray-50'

  return (
    <div className={`bg-white rounded-2xl border shadow-sm overflow-hidden ${cardBorder}`}>

      {/* Header */}
      <div className={`px-4 py-3 flex items-center justify-between ${headerBg}`}>
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-base font-bold text-gray-900">{header}</span>
          <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full
            ${order.order_type === 'dine_in' ? 'bg-blue-100 text-blue-700' : 'bg-purple-100 text-purple-700'}`}
          >
            {order.order_type === 'dine_in' ? 'Dine In' : 'Takeaway'}
          </span>
          {order.customer_name && (
            <span className="text-xs text-gray-500">{order.customer_name}</span>
          )}
        </div>
        <span className="text-xs text-gray-400 shrink-0 ml-2">{timeElapsed(order.created_at)}</span>
      </div>

      {/* Progress bar (cooking only) */}
      {order.status === 'cooking' && totalCount > 0 && (
        <div className="h-1 bg-gray-100">
          <div
            className="h-full bg-amber-400 transition-all duration-500"
            style={{ width: `${(readyCount / totalCount) * 100}%` }}
          />
        </div>
      )}

      {/* Items */}
      <div className="px-4 py-3 space-y-2.5">
        {items.map(item => (
          <div key={item.id} className="flex items-center gap-3">

            {/* Checkbox / indicator */}
            {order.status === 'cooking' ? (
              <button
                onClick={() => !item.is_ready && onTickItem(item.id, order.id)}
                disabled={item.is_ready || actioning === `${order.id}-${item.id}`}
                className={`w-7 h-7 rounded-lg border-2 flex items-center justify-center shrink-0 transition-all
                  ${item.is_ready
                    ? 'bg-green-500 border-green-500 text-white'
                    : 'border-gray-300 hover:border-amber-400 active:scale-95 cursor-pointer'
                  }`}
              >
                {item.is_ready && (
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                  </svg>
                )}
                {!item.is_ready && actioning === `${order.id}-${item.id}` && (
                  <div className="w-3 h-3 border-2 border-amber-400 border-t-transparent rounded-full animate-spin" />
                )}
              </button>
            ) : order.status === 'ready' ? (
              <span className="w-7 h-7 rounded-lg bg-green-500 flex items-center justify-center shrink-0">
                <svg className="w-4 h-4 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
                </svg>
              </span>
            ) : (
              <span className="w-7 h-7 rounded-lg bg-gray-100 flex items-center justify-center shrink-0">
                <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
              </span>
            )}

            <div className="flex-1 min-w-0">
              <p className={`text-sm font-medium ${item.is_ready ? 'text-gray-400 line-through' : 'text-gray-800'}`}>
                {item.menu_items?.name ?? 'Unknown item'}
              </p>
              {item.kitchen_note && (
                <p className="text-xs text-amber-600 mt-0.5">⚠ {item.kitchen_note}</p>
              )}
            </div>

            <span className={`text-sm font-bold shrink-0 ${item.is_ready ? 'text-gray-300' : 'text-gray-600'}`}>
              ×{item.quantity}
            </span>
          </div>
        ))}

        {order.notes && (
          <div className="pt-2 border-t border-dashed border-gray-100">
            <p className="text-xs text-gray-500 italic">"{order.notes}"</p>
          </div>
        )}
      </div>

      {/* Action / status footer */}
      {order.status === 'pending' && (
        <div className="px-4 pb-4">
          <button
            onClick={() => onStartCooking(order.id)}
            disabled={isActioningOrder}
            className="w-full py-3 bg-amber-500 hover:bg-amber-600 disabled:bg-amber-300 text-white font-semibold rounded-xl transition-colors tap-target"
          >
            {isActioningOrder ? 'Starting…' : '🍳 Start Cooking'}
          </button>
        </div>
      )}

      {order.status === 'cooking' && (
        <div className="px-4 pb-3">
          <p className="text-xs text-center font-medium text-amber-600">
            {readyCount === totalCount
              ? 'All items done — marking Ready…'
              : `${readyCount} / ${totalCount} items ticked`}
          </p>
        </div>
      )}

      {order.status === 'ready' && (
        <div className="px-4 pb-4">
          <div className="flex items-center gap-2 justify-center py-2.5 bg-green-50 rounded-xl">
            <svg className="w-4 h-4 text-green-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
            </svg>
            <span className="text-sm font-semibold text-green-700">Ready for pickup — waiter notified</span>
          </div>
        </div>
      )}
    </div>
  )
}
