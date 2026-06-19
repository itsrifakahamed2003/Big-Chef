import { useEffect, useState, useCallback } from 'react'
import { supabase } from '../lib/supabaseClient'

export function useSettings() {
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)

  const refetch = useCallback(async () => {
    const { data } = await supabase
      .from('restaurant_settings')
      .select('*')
      .eq('id', 1)
      .single()
    setSettings(data)
    setLoading(false)
  }, [])

  useEffect(() => { refetch() }, [refetch])

  return { settings, loading, refetch }
}
