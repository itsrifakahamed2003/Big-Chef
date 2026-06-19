import { useState, useEffect, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useOrderDetail } from '../../hooks/useOrders'
import { useMenuItems } from '../../hooks/useMenuItems'
import { useToast } from '../../context/ToastContext'
import { supabase } from '../../lib/supabaseClient'
import WaiterLayout from '../../components/common/WaiterLayout'
import { InlineLoader } from '../../components/common/LoadingSpinner'
import { formatCurrency } from '../../utils/formatCurrency'

export default function EditOrderPage() {
  const { id } = useParams()
  const { profile } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const { order, loading: orderLoading } = useOrderDetail(id)
  const { categories, items, isAvailable, loading: menuLoading } = useMenuItems()

  const [activeCat, setActiveCat] = useState(null)
  const [search, setSearch]       = useState('')
  const [cart, setCart]           = useState([])
  const [notes, setNotes]         = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [initialized, setInitialized] = useState(false)

  useEffect(() => {
    if (categories.length && !activeCat) setActiveCat(categories[0]?.id)
  }, [categories, activeCat])

  useEffect(() => {
    if (order && items.length && !initialized) {
      setNotes(order.notes ?? '')
      const initialCart = (order.order_items ?? []).map(oi => ({
        item: items.find(i => i.id === oi.menu_item_id) ?? { id: oi.menu_item_id, name: oi.menu_items?.name, price: oi.unit_price },
        qty: oi.quantity,
        kitchenNote: oi.kitchen_note ?? '',
      }))
      setCart(initialCart)
      setInitialized(true)
    }
  }, [order, items, initialized])

  const displayedItems = useMemo(() => {
    let list = search
      ? items.filter(i => i.name.toLowerCase().includes(search.toLowerCase()))
      : items.filter(i => i.category_id === activeCat)
    return list
  }, [items, activeCat, search])

  const cartTotal = cart.reduce((s, ci) => s + ci.item.price * ci.qty, 0)
  const cartCount = cart.reduce((s, ci) => s + ci.qty, 0)

  const addToCart = (item) => {
    if (!isAvailable(item.id)) return
    setCart(prev => {
      const idx = prev.findIndex(ci => ci.item.id === item.id)
      if (idx >= 0) { const n = [...prev]; n[idx] = { ...n[idx], qty: n[idx].qty + 1 }; return n }
      return [...prev, { item, qty: 1, kitchenNote: '' }]
    })
  }
  const updateQty = (itemId, delta) => {
    setCart(prev => prev.map(ci => ci.item.id === itemId ? { ...ci, qty: ci.qty + delta } : ci).filter(ci => ci.qty > 0))
  }
  const getQty = (itemId) => cart.find(ci => ci.item.id === itemId)?.qty ?? 0

  const handleSave = async () => {
    if (cart.length === 0) { toast.error('At least 1 item required'); return }
    if (!order || order.status !== 'pending') { toast.error('Only pending orders can be edited'); return }

    setSubmitting(true)
    try {
      await supabase.from('order_items').delete().eq('order_id', id)
      const newItems = cart.map(ci => ({
        order_id: id, menu_item_id: ci.item.id,
        quantity: ci.qty, unit_price: ci.item.price,
        kitchen_note: ci.kitchenNote || null,
      }))
      const { error } = await supabase.from('order_items').insert(newItems)
      if (error) throw error
      await supabase.from('orders').update({ notes: notes || null }).eq('id', id)
      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'order_edit',
        entity_type: 'order', entity_id: id,
        new_value: { item_count: cart.length },
      })
      toast.success('Order updated')
      navigate(`/waiter/order/${id}`)
    } catch (err) {
      toast.error(err.message ?? 'Failed to update order')
    } finally {
      setSubmitting(false)
    }
  }

  if (orderLoading || menuLoading || !initialized) return <WaiterLayout><InlineLoader /></WaiterLayout>
  if (!order || order.status !== 'pending') {
    return <WaiterLayout><p className="p-6 text-gray-500">This order can no longer be edited.</p></WaiterLayout>
  }

  return (
    <WaiterLayout>
      <div className="flex flex-col h-[calc(100vh-8rem)]">

        <div className="bg-white border-b border-gray-100 px-4 py-3 flex items-center gap-3">
          <button onClick={() => navigate(`/waiter/order/${id}`)} className="p-1.5 rounded-lg hover:bg-gray-100">
            <svg className="w-5 h-5 text-gray-500" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </button>
          <h1 className="text-base font-bold text-gray-900">Edit Order</h1>
        </div>

        <div className="bg-white border-b border-gray-100 px-4 pt-3 pb-2">
          <input
            type="text" placeholder="Search menu…"
            value={search}
            onChange={e => { setSearch(e.target.value); if (e.target.value) setActiveCat(null) }}
            className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
          />
          {!search && (
            <div className="flex gap-1 pt-2 pb-1 overflow-x-auto scrollbar-hide">
              {categories.map(cat => (
                <button key={cat.id} onClick={() => setActiveCat(cat.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${activeCat === cat.id ? 'bg-accent-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {displayedItems.map(item => {
              const avail = isAvailable(item.id)
              const qty = getQty(item.id)
              return (
                <div key={item.id} className={`bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm ${!avail ? 'opacity-50' : ''}`}>
                  <div className={`h-20 bg-gradient-to-br from-orange-100 to-amber-50 flex items-center justify-center ${avail ? 'cursor-pointer' : ''}`}
                    onClick={() => avail && addToCart(item)}>
                    <span className="text-2xl">🍽️</span>
                  </div>
                  <div className="p-2">
                    <p className="text-xs font-semibold text-gray-800 truncate">{item.name}</p>
                    <p className="text-xs text-accent-600 font-bold mt-0.5">{formatCurrency(item.price)}</p>
                    {qty === 0 ? (
                      <button onClick={() => avail && addToCart(item)} disabled={!avail}
                        className="mt-1.5 w-full py-1 bg-accent-50 hover:bg-accent-100 text-accent-600 text-xs font-semibold rounded-lg transition-colors disabled:opacity-40">
                        Add
                      </button>
                    ) : (
                      <div className="mt-1.5 flex items-center justify-between">
                        <button onClick={() => updateQty(item.id, -1)} className="w-7 h-7 rounded-lg bg-gray-100 text-gray-700 font-bold text-sm flex items-center justify-center">−</button>
                        <span className="text-sm font-bold">{qty}</span>
                        <button onClick={() => updateQty(item.id, +1)} className="w-7 h-7 rounded-lg bg-accent-500 text-white font-bold text-sm flex items-center justify-center">+</button>
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>

        {initialized && (
          <div className="bg-white border-t border-gray-100 px-4 py-3 space-y-2">
            {cart.length > 0 ? (
              <>
                <div className="flex items-center justify-between text-sm">
                  <span className="font-semibold text-gray-700">{cartCount} item{cartCount !== 1 ? 's' : ''}</span>
                  <span className="text-accent-600 font-bold">{formatCurrency(cartTotal)}</span>
                </div>
                <textarea
                  placeholder="Order notes (optional)"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  rows={2}
                  className="w-full text-xs px-2 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-accent-500 resize-none"
                />
                <button
                  onClick={handleSave}
                  disabled={submitting}
                  className="w-full py-3 bg-accent-500 hover:bg-accent-600 disabled:bg-accent-300 text-white font-semibold rounded-xl transition-colors"
                >
                  {submitting ? 'Saving…' : 'Save Changes'}
                </button>
              </>
            ) : (
              <p className="text-center text-sm text-gray-400 py-1">
                Cart is empty — add items above to save.
              </p>
            )}
          </div>
        )}
      </div>
    </WaiterLayout>
  )
}
