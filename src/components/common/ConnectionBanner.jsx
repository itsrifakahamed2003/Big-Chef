import { useEffect, useState } from 'react'

export default function ConnectionBanner({ queuedCount = 0 }) {
  const [online, setOnline] = useState(navigator.onLine)

  useEffect(() => {
    const on  = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online',  on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online',  on)
      window.removeEventListener('offline', off)
    }
  }, [])

  if (online && queuedCount === 0) return null

  if (!online) {
    return (
      <div className="w-full bg-red-500 text-white text-center text-sm py-2 px-4 font-medium z-50">
        Offline
        {queuedCount > 0 && ` — ${queuedCount} order${queuedCount > 1 ? 's' : ''} queued`}
      </div>
    )
  }

  // Back online but still draining the sync queue
  return (
    <div className="w-full bg-amber-500 text-white text-center text-sm py-2 px-4 font-medium z-50">
      Syncing {queuedCount} queued order{queuedCount > 1 ? 's' : ''}…
    </div>
  )
}
