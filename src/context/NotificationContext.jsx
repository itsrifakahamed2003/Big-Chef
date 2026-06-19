import { createContext, useContext, useEffect, useReducer, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'
import { useAuth } from './AuthContext'

const NotificationContext = createContext(null)

function reducer(state, action) {
  switch (action.type) {
    case 'SET':
      return action.payload
    case 'PREPEND':
      return [action.payload, ...state]
    case 'MARK_READ':
      return state.map(n => n.id === action.payload ? { ...n, is_read: true } : n)
    case 'MARK_ALL_READ':
      return state.map(n => ({ ...n, is_read: true }))
    default:
      return state
  }
}

export function NotificationProvider({ children }) {
  const { profile } = useAuth()
  const [notifications, dispatch] = useReducer(reducer, [])

  const unreadCount = notifications.filter(n => !n.is_read).length

  const fetchNotifications = useCallback(async (userId) => {
    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('recipient_id', userId)
      .order('created_at', { ascending: false })
      .limit(50)
    if (data) dispatch({ type: 'SET', payload: data })
  }, [])

  const markRead = useCallback(async (id) => {
    dispatch({ type: 'MARK_READ', payload: id })
    await supabase.from('notifications').update({ is_read: true }).eq('id', id)
  }, [])

  const markAllRead = useCallback(async () => {
    if (!profile) return
    dispatch({ type: 'MARK_ALL_READ' })
    await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('recipient_id', profile.id)
      .eq('is_read', false)
  }, [profile])

  useEffect(() => {
    if (!profile) return
    fetchNotifications(profile.id)

    const channel = supabase
      .channel(`notifications:${profile.id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `recipient_id=eq.${profile.id}` },
        (payload) => {
          dispatch({ type: 'PREPEND', payload: payload.new })
          window.dispatchEvent(new CustomEvent('new-notification', { detail: payload.new }))
        }
      )
      .subscribe()

    return () => supabase.removeChannel(channel)
  }, [profile, fetchNotifications])

  return (
    <NotificationContext.Provider value={{ notifications, unreadCount, markRead, markAllRead }}>
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  const ctx = useContext(NotificationContext)
  if (!ctx) throw new Error('useNotifications must be used within NotificationProvider')
  return ctx
}
