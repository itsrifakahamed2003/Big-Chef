import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'

export function useMenuItems() {
  const [categories, setCategories] = useState([])
  const [items, setItems] = useState([])
  const [availability, setAvailability] = useState({})
  const [loading, setLoading] = useState(true)

  const fetchAll = useCallback(async () => {
    const [{ data: cats }, { data: menuItems }, { data: avail }] = await Promise.all([
      supabase.from('menu_categories').select('*').order('display_order'),
      supabase.from('menu_items').select('*').eq('is_available', true).order('name'),
      supabase.from('food_availability').select('*'),
    ])
    setCategories(cats ?? [])
    setItems(menuItems ?? [])
    const map = {}
    ;(avail ?? []).forEach(a => { map[a.menu_item_id] = a.status })
    setAvailability(map)
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchAll()
    const channel = supabase
      .channel('avail_watch')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'food_availability' }, (payload) => {
        if (payload.new) {
          setAvailability(prev => ({ ...prev, [payload.new.menu_item_id]: payload.new.status }))
        }
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [fetchAll])

  const isAvailable = (itemId) => {
    const s = availability[itemId]
    return !s || s === 'available'
  }

  return { categories, items, availability, loading, isAvailable, refetch: fetchAll }
}
