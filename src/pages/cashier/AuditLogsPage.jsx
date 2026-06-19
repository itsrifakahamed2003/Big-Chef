import { useState, useEffect, useCallback } from 'react'
import { supabase } from '../../lib/supabaseClient'
import { formatDateTime } from '../../utils/dateHelpers'
import CashierLayout from '../../components/common/CashierLayout'
import { InlineLoader } from '../../components/common/LoadingSpinner'

const PAGE_SIZE = 25

const ACTION_OPTIONS = [
  { value: 'all',               label: 'All actions' },
  { value: 'payment_confirmed', label: 'Payment confirmed' },
  { value: 'create_staff',      label: 'Create staff' },
  { value: 'activate_staff',    label: 'Activate staff' },
  { value: 'deactivate_staff',  label: 'Deactivate staff' },
  { value: 'change_role',       label: 'Change role' },
  { value: 'create',            label: 'Create' },
  { value: 'update',            label: 'Update' },
  { value: 'delete',            label: 'Delete' },
  { value: 'toggle_available',  label: 'Toggle availability' },
]

const ACTION_COLORS = {
  payment_confirmed: 'bg-green-100 text-green-700',
  create_staff:      'bg-blue-100 text-blue-700',
  activate_staff:    'bg-green-100 text-green-700',
  deactivate_staff:  'bg-gray-100 text-gray-500',
  change_role:       'bg-purple-100 text-purple-700',
  create:            'bg-blue-100 text-blue-700',
  update:            'bg-amber-100 text-amber-700',
  delete:            'bg-red-100 text-red-600',
  toggle_available:  'bg-amber-100 text-amber-700',
}

function ActionBadge({ action }) {
  const color = ACTION_COLORS[action] ?? 'bg-gray-100 text-gray-500'
  return (
    <span className={`inline-flex px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap ${color}`}>
      {action?.replace(/_/g, ' ')}
    </span>
  )
}

export default function AuditLogsPage() {
  const [logs,    setLogs]    = useState([])
  const [total,   setTotal]   = useState(0)
  const [page,    setPage]    = useState(0)
  const [loading, setLoading] = useState(true)

  const [actionFilter, setActionFilter] = useState('all')
  const [fromDate,     setFromDate]     = useState('')

  const fetchLogs = useCallback(async (p, action, from) => {
    setLoading(true)
    const rangeFrom = p * PAGE_SIZE
    const rangeTo   = rangeFrom + PAGE_SIZE - 1

    let q = supabase
      .from('audit_logs')
      .select(
        'id, created_at, action, entity_type, entity_id, new_value, user_id, users(full_name, email)',
        { count: 'exact' }
      )
      .order('created_at', { ascending: false })
      .range(rangeFrom, rangeTo)

    if (action !== 'all') q = q.eq('action', action)
    if (from)             q = q.gte('created_at', new Date(from + 'T00:00:00').toISOString())

    const { data, count } = await q
    setLogs(data ?? [])
    setTotal(count ?? 0)
    setLoading(false)
  }, [])

  useEffect(() => {
    setPage(0)
    fetchLogs(0, actionFilter, fromDate)
  }, [actionFilter, fromDate, fetchLogs])

  const goPage = (p) => {
    setPage(p)
    fetchLogs(p, actionFilter, fromDate)
  }

  const totalPages = Math.ceil(total / PAGE_SIZE)

  const pageNumbers = () => {
    if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i)
    const start = Math.max(0, Math.min(page - 3, totalPages - 7))
    return Array.from({ length: 7 }, (_, i) => start + i)
  }

  return (
    <CashierLayout>
      <div className="max-w-5xl">

        <div className="flex items-center justify-between mb-5">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Audit Log</h1>
            <p className="text-sm text-gray-500 mt-0.5">{total} entries</p>
          </div>
        </div>

        {/* Filters */}
        <div className="flex gap-2 mb-4 flex-wrap">
          <select
            value={actionFilter}
            onChange={e => setActionFilter(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-accent-500"
          >
            {ACTION_OPTIONS.map(o => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <div className="flex items-center gap-2">
            <label className="text-xs text-gray-500 whitespace-nowrap">From:</label>
            <input
              type="date"
              value={fromDate}
              onChange={e => setFromDate(e.target.value)}
              className="px-3 py-2 border border-gray-200 rounded-xl text-sm bg-white focus:outline-none focus:ring-2 focus:ring-accent-500"
            />
            {fromDate && (
              <button
                onClick={() => setFromDate('')}
                className="text-xs text-gray-400 hover:text-gray-600 px-2 py-1 border border-gray-200 rounded-lg"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {loading ? <InlineLoader /> : (
          <>
            <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden">
              {logs.length === 0 ? (
                <p className="p-8 text-center text-gray-400 text-sm">No audit log entries found.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm min-w-[640px]">
                    <thead>
                      <tr className="border-b border-gray-50">
                        <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400 whitespace-nowrap">Time</th>
                        <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400">User</th>
                        <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400">Action</th>
                        <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400">Entity</th>
                        <th className="text-left px-4 py-3 text-xs font-semibold text-gray-400">Details</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                      {logs.map(log => (
                        <tr key={log.id} className="hover:bg-gray-50/50 transition-colors">
                          <td className="px-4 py-2.5 text-xs text-gray-400 whitespace-nowrap">
                            {formatDateTime(log.created_at)}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-gray-600 max-w-[140px] truncate">
                            {log.users?.full_name ?? log.users?.email ?? (
                              <span className="text-gray-300">{String(log.user_id ?? '').slice(0, 8)}</span>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <ActionBadge action={log.action} />
                          </td>
                          <td className="px-4 py-2.5 text-xs text-gray-500">
                            {log.entity_type && (
                              <span className="capitalize">{log.entity_type.replace(/_/g, ' ')}</span>
                            )}
                            {log.entity_id && (
                              <span className="text-gray-300 ml-1 font-mono">
                                #{String(log.entity_id).length > 8
                                  ? String(log.entity_id).slice(0, 8) + '…'
                                  : log.entity_id}
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-2.5 text-xs text-gray-400 max-w-xs">
                            {log.new_value && (
                              <span className="truncate block">
                                {JSON.stringify(log.new_value).slice(0, 80)}
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between mt-4 flex-wrap gap-2">
                <p className="text-xs text-gray-400">
                  {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}
                </p>
                <div className="flex gap-1">
                  <button
                    onClick={() => goPage(page - 1)}
                    disabled={page === 0}
                    className="px-3 py-1.5 text-xs font-medium border border-gray-200 rounded-lg disabled:opacity-30 hover:bg-gray-50 transition-colors"
                  >
                    ←
                  </button>
                  {pageNumbers().map(p => (
                    <button
                      key={p}
                      onClick={() => goPage(p)}
                      className={`px-3 py-1.5 text-xs font-medium border rounded-lg transition-colors
                        ${p === page
                          ? 'bg-accent-500 text-white border-accent-500'
                          : 'border-gray-200 hover:bg-gray-50'}`}
                    >
                      {p + 1}
                    </button>
                  ))}
                  <button
                    onClick={() => goPage(page + 1)}
                    disabled={page >= totalPages - 1}
                    className="px-3 py-1.5 text-xs font-medium border border-gray-200 rounded-lg disabled:opacity-30 hover:bg-gray-50 transition-colors"
                  >
                    →
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </CashierLayout>
  )
}
