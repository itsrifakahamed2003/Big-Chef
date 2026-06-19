import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'

export function useWaiterOrders(waiterId) {
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchOrders = useCallback(async () => {
    if (!waiterId) return
    const { data } = await supabase
      .from('orders')
      .select('*, tables(table_number), order_items(*, menu_items(name))')
      .eq('waiter_id', waiterId)
      .not('status', 'in', '(completed,cancelled)')
      .order('created_at', { ascending: false })
    setOrders(data ?? [])
    setLoading(false)
  }, [waiterId])

  useEffect(() => {
    fetchOrders()
    if (!waiterId) return
    const channel = supabase
      .channel(`waiter_orders_${waiterId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `waiter_id=eq.${waiterId}` },
        () => fetchOrders()
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' },
        () => fetchOrders()
      )
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [waiterId, fetchOrders])

  return { orders, loading, refetch: fetchOrders }
}

export function useOrderDetail(orderId) {
  const [order, setOrder] = useState(null)
  const [loading, setLoading] = useState(true)

  const fetchOrder = useCallback(async () => {
    if (!orderId) return
    const { data } = await supabase
      .from('orders')
      .select('*, tables(table_number), order_items(*, menu_items(name, category_id))')
      .eq('id', orderId)
      .single()
    setOrder(data)
    setLoading(false)
  }, [orderId])

  useEffect(() => {
    fetchOrder()
    const channel = supabase
      .channel(`order_detail_${orderId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `id=eq.${orderId}` },
        () => fetchOrder()
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' },
        () => fetchOrder()
      )
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [orderId, fetchOrder])

  return { order, loading, refetch: fetchOrder }
}
