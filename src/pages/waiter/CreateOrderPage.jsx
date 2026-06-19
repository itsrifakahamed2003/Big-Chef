import { useState, useMemo, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useMenuItems } from '../../hooks/useMenuItems'
import { useTables } from '../../hooks/useTables'
import { useToast } from '../../context/ToastContext'
import { useOfflineQueue } from '../../context/OfflineQueueContext'
import { supabase } from '../../lib/supabaseClient'
import WaiterLayout from '../../components/common/WaiterLayout'
import { InlineLoader } from '../../components/common/LoadingSpinner'
import { formatCurrency } from '../../utils/formatCurrency'

export default function CreateOrderPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const navigate = useNavigate()

  const { categories, items, isAvailable, loading: menuLoading, availability } = useMenuItems()
  const { tables, loading: tablesLoading } = useTables()
  const { addToQueue, online } = useOfflineQueue()

  const [orderType, setOrderType]     = useState('dine_in')
  const [selectedTable, setSelectedTable] = useState(null)
  const [customerName, setCustomerName]   = useState('')
  const [activeCat, setActiveCat]         = useState(null)
  const [search, setSearch]               = useState('')
  const [cart, setCart]                   = useState([])
  const [notes, setNotes]                 = useState('')
  const [cartOpen, setCartOpen]           = useState(false)
  const [submitting, setSubmitting]       = useState(false)

  useEffect(() => {
    if (categories.length && !activeCat) setActiveCat(categories[0]?.id)
  }, [categories, activeCat])

  // Remove out-of-stock items from cart when availability changes
  useEffect(() => {
    setCart(prev => {
      const filtered = prev.filter(ci => isAvailable(ci.item.id))
      if (filtered.length < prev.length) {
        toast.warning('Some items removed from cart — now out of stock')
      }
      return filtered
    })
  }, [availability]) // eslint-disable-line

  const displayedItems = useMemo(() => {
    let list = search
      ? items.filter(i => i.name.toLowerCase().includes(search.toLowerCase()))
      : items.filter(i => i.category_id === activeCat)
    return list
  }, [items, activeCat, search])

  const cartTotal  = cart.reduce((s, ci) => s + ci.item.price * ci.qty, 0)
  const cartCount  = cart.reduce((s, ci) => s + ci.qty, 0)

  const addToCart = (item) => {
    if (!isAvailable(item.id)) return
    setCart(prev => {
      const idx = prev.findIndex(ci => ci.item.id === item.id)
      if (idx >= 0) {
        const next = [...prev]
        next[idx] = { ...next[idx], qty: next[idx].qty + 1 }
        return next
      }
      return [...prev, { item, qty: 1, kitchenNote: '' }]
    })
  }

  const updateQty = (itemId, delta) => {
    setCart(prev => {
      const next = prev.map(ci => ci.item.id === itemId ? { ...ci, qty: ci.qty + delta } : ci)
      return next.filter(ci => ci.qty > 0)
    })
  }

  const getQty = (itemId) => cart.find(ci => ci.item.id === itemId)?.qty ?? 0

  const availableTables = tables.filter(t => t.status === 'available')

  async function getNextToken() {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const { data } = await supabase
      .from('orders')
      .select('token_number')
      .eq('order_type', 'takeaway')
      .gte('created_at', today.toISOString())
      .order('created_at', { ascending: false })
      .limit(1)
    if (!data?.length) return 'T-01'
    const last = data[0].token_number?.replace('T-', '') ?? '0'
    const next = String(parseInt(last, 10) + 1).padStart(2, '0')
    return `T-${next}`
  }

  const handleSubmit = async () => {
    if (cart.length === 0) { toast.error('At least 1 item required'); return }
    if (orderType === 'dine_in' && !selectedTable) { toast.error('Please select a table'); return }
    if (orderType === 'dine_in') {
      const t = tables.find(t => t.id === selectedTable)
      if (t?.status === 'occupied') { toast.error('Table is occupied — choose another'); return }
    }

    setSubmitting(true)
    try {
      const orderId = crypto.randomUUID()
      let tokenNumber = null
      if (orderType === 'takeaway') tokenNumber = await getNextToken()

      const orderRow = {
        id:            orderId,
        table_id:      orderType === 'dine_in' ? selectedTable : null,
        waiter_id:     profile.id,
        order_type:    orderType,
        token_number:  tokenNumber,
        customer_name: customerName || null,
        status:        'pending',
        notes:         notes || null,
      }
      const orderItems = cart.map(ci => ({
        order_id:     orderId,
        menu_item_id: ci.item.id,
        quantity:     ci.qty,
        unit_price:   ci.item.price,
        kitchen_note: ci.kitchenNote || null,
      }))

      // Offline path — save to IndexedDB
      if (!online) {
        await addToQueue({ id: orderId, order: orderRow, items: orderItems })
        toast.info('You\'re offline — order saved and will sync when back online')
        navigate('/waiter')
        return
      }

      // Online path
      const { error: orderErr } = await supabase.from('orders').upsert(orderRow, { onConflict: 'id', ignoreDuplicates: true })
      if (orderErr) throw orderErr

      const { error: itemsErr } = await supabase.from('order_items').insert(orderItems)
      if (itemsErr) throw itemsErr

      await supabase.from('audit_logs').insert({
        user_id: profile.id, action: 'order_create',
        entity_type: 'order', entity_id: orderId,
        new_value: { order_type: orderType, item_count: cart.length },
      })

      toast.success('Order placed!')
      navigate(`/waiter/order/${orderId}`)
    } catch (err) {
      toast.error(err.message ?? 'Failed to place order')
    } finally {
      setSubmitting(false)
    }
  }

  if (menuLoading || tablesLoading) {
    return <WaiterLayout><InlineLoader /></WaiterLayout>
  }

  return (
    <WaiterLayout>
      <div className="flex flex-col h-[calc(100vh-8rem)]">

        {/* Order type + table/takeaway selector */}
        <div className="bg-white border-b border-gray-100 px-4 py-3 space-y-3">
          <div className="flex rounded-xl overflow-hidden border border-gray-200">
            {[['dine_in','Dine In'],['takeaway','Takeaway']].map(([val, label]) => (
              <button
                key={val}
                onClick={() => { setOrderType(val); setSelectedTable(null) }}
                className={`flex-1 py-2.5 text-sm font-semibold transition-colors ${orderType === val ? 'bg-accent-500 text-white' : 'bg-white text-gray-600 hover:bg-gray-50'}`}
              >
                {label}
              </button>
            ))}
          </div>

          {orderType === 'dine_in' ? (
            <div>
              <p className="text-xs font-medium text-gray-500 mb-2">Select Table</p>
              <div className="flex flex-wrap gap-2">
                {availableTables.length === 0 && (
                  <p className="text-sm text-red-500">All tables are occupied</p>
                )}
                {tables.map(t => (
                  <button
                    key={t.id}
                    disabled={t.status === 'occupied'}
                    onClick={() => setSelectedTable(t.id)}
                    className={`w-12 h-12 rounded-xl text-sm font-semibold border transition-colors
                      ${t.status === 'occupied' ? 'bg-red-50 border-red-200 text-red-400 cursor-not-allowed' :
                        selectedTable === t.id ? 'bg-accent-500 border-accent-500 text-white' :
                        'bg-white border-gray-200 text-gray-700 hover:border-accent-300'}`}
                  >
                    {t.table_number}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <input
              type="text"
              placeholder="Customer name (optional)"
              value={customerName}
              onChange={e => setCustomerName(e.target.value)}
              className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
            />
          )}
        </div>

        {/* Search + category tabs */}
        <div className="bg-white border-b border-gray-100">
          <div className="px-4 pt-3 pb-2">
            <input
              type="text"
              placeholder="Search menu…"
              value={search}
              onChange={e => { setSearch(e.target.value); if (e.target.value) setActiveCat(null) }}
              className="w-full px-3 py-2 bg-gray-50 border border-gray-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-accent-500"
            />
          </div>
          {!search && (
            <div className="flex gap-1 px-4 pb-3 overflow-x-auto scrollbar-hide">
              {categories.map(cat => (
                <button
                  key={cat.id}
                  onClick={() => setActiveCat(cat.id)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-semibold transition-colors ${activeCat === cat.id ? 'bg-accent-500 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'}`}
                >
                  {cat.name}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Menu grid */}
        <div className="flex-1 overflow-y-auto px-4 py-3">
          {displayedItems.length === 0 ? (
            <p className="text-center text-sm text-gray-400 py-12">No items found</p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {displayedItems.map(item => {
                const avail = isAvailable(item.id)
                const qty   = getQty(item.id)
                return (
                  <div
                    key={item.id}
                    className={`bg-white rounded-2xl border border-gray-100 overflow-hidden shadow-sm ${!avail ? 'opacity-50' : ''}`}
                  >
                    <div
                      className={`h-24 bg-gradient-to-br from-orange-100 to-amber-50 flex items-center justify-center ${avail ? 'cursor-pointer active:scale-95 transition-transform' : ''}`}
                      onClick={() => avail && addToCart(item)}
                    >
                      {item.image_url ? (
                        <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-3xl">🍽️</span>
                      )}
                    </div>
                    <div className="p-2">
                      <p className="text-xs font-semibold text-gray-800 leading-tight truncate">{item.name}</p>
                      <p className="text-xs text-accent-600 font-bold mt-0.5">{formatCurrency(item.price)}</p>
                      {!avail ? (
                        <p className="text-[10px] text-red-500 mt-1">Out of stock</p>
                      ) : qty === 0 ? (
                        <button
                          onClick={() => addToCart(item)}
                          className="mt-1.5 w-full py-1 bg-accent-50 hover:bg-accent-100 text-accent-600 text-xs font-semibold rounded-lg transition-colors"
                        >
                          Add
                        </button>
                      ) : (
                        <div className="mt-1.5 flex items-center justify-between">
                          <button onClick={() => updateQty(item.id, -1)} className="w-7 h-7 rounded-lg bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-sm flex items-center justify-center">−</button>
                          <span className="text-sm font-bold text-gray-900">{qty}</span>
                          <button onClick={() => updateQty(item.id, +1)} className="w-7 h-7 rounded-lg bg-accent-500 hover:bg-accent-600 text-white font-bold text-sm flex items-center justify-center">+</button>
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>

        {/* Cart bar / submit */}
        {cart.length > 0 && (
          <div className="bg-white border-t border-gray-100 px-4 py-3 space-y-2">
            <button
              onClick={() => setCartOpen(o => !o)}
              className="w-full flex items-center justify-between text-sm"
            >
              <span className="font-semibold text-gray-700">{cartCount} item{cartCount !== 1 ? 's' : ''} in cart</span>
              <span className="text-accent-600 font-bold">{formatCurrency(cartTotal)}</span>
            </button>

            {cartOpen && (
              <div className="space-y-2 max-h-40 overflow-y-auto">
                {cart.map(ci => (
                  <div key={ci.item.id} className="flex items-center gap-2">
                    <span className="flex-1 text-xs text-gray-700 truncate">{ci.item.name}</span>
                    <div className="flex items-center gap-1">
                      <button onClick={() => updateQty(ci.item.id, -1)} className="w-6 h-6 rounded-md bg-gray-100 text-gray-700 font-bold text-xs flex items-center justify-center">−</button>
                      <span className="text-xs font-bold w-4 text-center">{ci.qty}</span>
                      <button onClick={() => updateQty(ci.item.id, +1)} className="w-6 h-6 rounded-md bg-accent-100 text-accent-700 font-bold text-xs flex items-center justify-center">+</button>
                    </div>
                    <span className="text-xs font-semibold text-gray-800 w-16 text-right">{formatCurrency(ci.item.price * ci.qty)}</span>
                  </div>
                ))}
                <textarea
                  placeholder="Order notes (optional)"
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  rows={2}
                  className="w-full text-xs px-2 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-1 focus:ring-accent-500 resize-none"
                />
              </div>
            )}

            <button
              onClick={handleSubmit}
              disabled={submitting}
              className="w-full py-3 bg-accent-500 hover:bg-accent-600 disabled:bg-accent-300 text-white font-semibold rounded-xl transition-colors tap-target"
            >
              {submitting ? 'Placing Order…' : `Place Order · ${formatCurrency(cartTotal)}`}
            </button>
          </div>
        )}
      </div>
    </WaiterLayout>
  )
}
