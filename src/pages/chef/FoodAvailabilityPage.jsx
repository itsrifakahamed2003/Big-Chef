import { useState, useEffect, useCallback } from 'react'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { supabase } from '../../lib/supabaseClient'
import ChefLayout from '../../components/common/ChefLayout'
import EmptyState from '../../components/common/EmptyState'
import { InlineLoader } from '../../components/common/LoadingSpinner'

const STATUS_CONFIG = {
  available:        { label: 'Available', activeBg: 'bg-green-500', activeText: 'text-white' },
  temp_unavailable: { label: 'Temp Off',  activeBg: 'bg-amber-500', activeText: 'text-white' },
  out_of_stock:     { label: 'Out',       activeBg: 'bg-red-500',   activeText: 'text-white' },
}

export default function FoodAvailabilityPage() {
  const { profile } = useAuth()
  const toast = useToast()
  const [categories, setCategories] = useState([])
  const [items, setItems] = useState([])
  const [availability, setAvailability] = useState({})
  const [loading, setLoading] = useState(true)
  const [updating, setUpdating] = useState(null)

  const fetchData = useCallback(async () => {
    const [{ data: cats }, { data: menuItems }, { data: avail }] = await Promise.all([
      supabase.from('menu_categories').select('*').order('display_order'),
      supabase.from('menu_items').select('*').order('name'),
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
    fetchData()
    const channel = supabase
      .channel('chef_avail_page')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'food_availability' }, (payload) => {
        if (payload.new) {
          setAvailability(prev => ({ ...prev, [payload.new.menu_item_id]: payload.new.status }))
        }
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [fetchData])

  const updateStatus = async (menuItemId, newStatus) => {
    if (updating === menuItemId) return
    setUpdating(menuItemId)
    // Optimistic update
    setAvailability(prev => ({ ...prev, [menuItemId]: newStatus }))
    try {
      const { error } = await supabase
        .from('food_availability')
        .upsert(
          { menu_item_id: menuItemId, status: newStatus, changed_by: profile.id, changed_at: new Date().toISOString() },
          { onConflict: 'menu_item_id' }
        )
      if (error) throw error
      await supabase.from('audit_logs').insert({
        user_id: profile.id,
        action: 'availability_change',
        entity_type: 'menu_item',
        entity_id: String(menuItemId),
        new_value: { status: newStatus },
      })
    } catch (err) {
      // Revert optimistic update on failure
      setAvailability(prev => ({ ...prev, [menuItemId]: availability[menuItemId] ?? 'available' }))
      toast.error(err.message ?? 'Failed to update availability')
    } finally {
      setUpdating(null)
    }
  }

  if (loading) {
    return <ChefLayout><InlineLoader /></ChefLayout>
  }

  const hasItems = items.length > 0

  return (
    <ChefLayout>
      <div className="px-4 pt-4">
        <div className="mb-4">
          <h1 className="text-lg font-bold text-gray-900">Food Availability</h1>
          <p className="text-sm text-gray-500 mt-0.5">Toggle what the kitchen can serve right now</p>
        </div>

        {/* Legend */}
        <div className="flex gap-2 mb-4 flex-wrap">
          {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
            <span key={key} className={`${cfg.activeBg} ${cfg.activeText} text-xs font-semibold px-2.5 py-1 rounded-full`}>
              {cfg.label}
            </span>
          ))}
        </div>

        {!hasItems ? (
          <EmptyState icon="🍽️" title="No menu items" message="Menu items will appear here once added by the cashier." />
        ) : (
          <div className="space-y-6 pb-6">
            {categories.map(cat => {
              const catItems = items.filter(i => i.category_id === cat.id)
              if (catItems.length === 0) return null
              return (
                <div key={cat.id}>
                  <h2 className="text-xs font-bold text-gray-400 uppercase tracking-wider mb-2">{cat.name}</h2>
                  <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden divide-y divide-gray-50">
                    {catItems.map(item => {
                      const status = availability[item.id] ?? 'available'
                      const isUpdating = updating === item.id
                      return (
                        <div key={item.id} className="px-4 py-3 flex items-center gap-3">
                          <div className="flex-1 min-w-0">
                            <p className={`text-sm font-semibold truncate ${!item.is_available ? 'text-gray-400' : 'text-gray-800'}`}>
                              {item.name}
                            </p>
                            {!item.is_available && (
                              <p className="text-[10px] text-gray-400">Removed from menu</p>
                            )}
                          </div>

                          {isUpdating ? (
                            <div className="w-5 h-5 border-2 border-accent-400 border-t-transparent rounded-full animate-spin shrink-0" />
                          ) : (
                            <div className="flex gap-1 shrink-0">
                              {Object.entries(STATUS_CONFIG).map(([key, cfg]) => (
                                <button
                                  key={key}
                                  onClick={() => status !== key && updateStatus(item.id, key)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all
                                    ${status === key
                                      ? `${cfg.activeBg} ${cfg.activeText} shadow-sm scale-105`
                                      : 'bg-gray-100 text-gray-400 hover:bg-gray-200 hover:text-gray-600'
                                    }`}
                                >
                                  {cfg.label}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </ChefLayout>
  )
}
