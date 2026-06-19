import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'

export function useTables() {
  const [tables, setTables] = useState([])
  const [loading, setLoading] = useState(true)

  const fetchTables = useCallback(async () => {
    const { data } = await supabase.from('tables').select('*').order('table_number')
    setTables(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchTables()
    const channel = supabase
      .channel('tables_watch')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tables' }, (payload) => {
        if (payload.new) {
          setTables(prev => prev.map(t => t.id === payload.new.id ? payload.new : t))
        }
      })
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [fetchTables])

  return { tables, loading, refetch: fetchTables }
}
