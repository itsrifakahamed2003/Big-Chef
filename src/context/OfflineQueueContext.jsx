import { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'
import { enqueueOrder, getQueue, removeFromQueue, updateRetries, getQueueCount } from '../lib/offlineDb'

const OfflineQueueContext = createContext(null)

const MAX_RETRIES  = 5
const BASE_DELAY   = 1000  // 1s → 2s → 4s → 8s → 16s

function backoffDelay(retries) {
  return Math.min(BASE_DELAY * Math.pow(2, retries), 32000)
}

async function submitOrderToSupabase({ order, items }) {
  // Use upsert so a retry with the same UUID never creates a duplicate
  const { error: orderErr } = await supabase
    .from('orders')
    .upsert(order, { onConflict: 'id', ignoreDuplicates: true })
  if (orderErr) throw orderErr

  // Check if items already exist (idempotent retry)
  const { data: existing } = await supabase
    .from('order_items')
    .select('id')
    .eq('order_id', order.id)
    .limit(1)
  if (!existing || existing.length === 0) {
    const { error: itemsErr } = await supabase.from('order_items').insert(items)
    if (itemsErr) throw itemsErr
  }
}

export function OfflineQueueProvider({ children }) {
  const [queuedCount, setQueuedCount] = useState(0)
  const [online, setOnline]           = useState(navigator.onLine)
  const processingRef                 = useRef(false)

  const refreshCount = useCallback(async () => {
    const count = await getQueueCount()
    setQueuedCount(count)
  }, [])

  // Expose add-to-queue for waiter order create
  const addToQueue = useCallback(async (payload) => {
    await enqueueOrder(payload)
    await refreshCount()
  }, [refreshCount])

  const processQueue = useCallback(async () => {
    if (processingRef.current) return
    if (!navigator.onLine) return

    // Confirm Supabase is reachable with a lightweight ping
    try {
      await supabase.from('restaurant_settings').select('id').limit(1).single()
    } catch {
      return  // Supabase unreachable, try again later
    }

    processingRef.current = true
    try {
      const queue = await getQueue()
      for (const entry of queue) {
        if (entry.retries >= MAX_RETRIES) {
          await removeFromQueue(entry.id)
          await refreshCount()
          continue
        }

        // Respect backoff — don't retry too soon
        if (entry.lastAttempt) {
          const elapsed = Date.now() - entry.lastAttempt
          const required = backoffDelay(entry.retries)
          if (elapsed < required) continue
        }

        try {
          await submitOrderToSupabase({ order: entry.order, items: entry.items })
          await removeFromQueue(entry.id)
          await refreshCount()

          // Notify via custom event (ToastContext not available here directly)
          window.dispatchEvent(new CustomEvent('offline-order-synced', {
            detail: { orderId: entry.id },
          }))
        } catch {
          const newRetries = entry.retries + 1
          await updateRetries(entry.id, newRetries, Date.now())
          if (newRetries >= MAX_RETRIES) {
            window.dispatchEvent(new CustomEvent('offline-order-failed', {
              detail: { orderId: entry.id },
            }))
          }
          // Schedule next retry
          setTimeout(() => processQueue(), backoffDelay(newRetries))
        }
      }
    } finally {
      processingRef.current = false
    }
  }, [refreshCount])

  // Online/offline listeners
  useEffect(() => {
    const onOnline  = () => { setOnline(true);  processQueue() }
    const onOffline = () => { setOnline(false) }

    window.addEventListener('online',  onOnline)
    window.addEventListener('offline', onOffline)
    return () => {
      window.removeEventListener('online',  onOnline)
      window.removeEventListener('offline', onOffline)
    }
  }, [processQueue])

  // On mount: load count + try to process any leftover queued orders
  useEffect(() => {
    refreshCount()
    if (navigator.onLine) processQueue()
  }, [refreshCount, processQueue])

  return (
    <OfflineQueueContext.Provider value={{ queuedCount, online, addToQueue, processQueue }}>
      {children}
    </OfflineQueueContext.Provider>
  )
}

export function useOfflineQueue() {
  const ctx = useContext(OfflineQueueContext)
  if (!ctx) throw new Error('useOfflineQueue must be used within OfflineQueueProvider')
  return ctx
}
