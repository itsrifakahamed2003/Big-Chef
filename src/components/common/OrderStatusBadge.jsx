const STATUS_CONFIG = {
  pending:   { label: 'Pending',   bg: 'bg-gray-100',   text: 'text-gray-600',   dot: 'bg-gray-400'   },
  cooking:   { label: 'Cooking',   bg: 'bg-amber-100',  text: 'text-amber-700',  dot: 'bg-amber-500'  },
  ready:     { label: 'Ready',     bg: 'bg-green-100',  text: 'text-green-700',  dot: 'bg-green-500'  },
  served:    { label: 'Served',    bg: 'bg-blue-100',   text: 'text-blue-700',   dot: 'bg-blue-500'   },
  paid:      { label: 'Paid',      bg: 'bg-teal-100',   text: 'text-teal-700',   dot: 'bg-teal-500'   },
  completed: { label: 'Completed', bg: 'bg-gray-800',   text: 'text-gray-100',   dot: 'bg-gray-300'   },
  cancelled: { label: 'Cancelled', bg: 'bg-red-100',    text: 'text-red-700',    dot: 'bg-red-500'    },
}

export default function OrderStatusBadge({ status, size = 'sm' }) {
  const cfg = STATUS_CONFIG[status] ?? STATUS_CONFIG.pending
  const padding = size === 'lg' ? 'px-3 py-1.5 text-sm' : 'px-2.5 py-1 text-xs'
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full font-medium ${cfg.bg} ${cfg.text} ${padding}`}>
      <span className={`w-1.5 h-1.5 rounded-full ${cfg.dot}`} />
      {cfg.label}
    </span>
  )
}
