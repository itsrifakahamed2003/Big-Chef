import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { supabase } from '../../lib/supabaseClient'
import { formatCurrency } from '../../utils/formatCurrency'
import CashierLayout from '../../components/common/CashierLayout'
import { InlineLoader } from '../../components/common/LoadingSpinner'

function currentMonth() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}

function monthRange(monthStr) {
  const [y, m] = monthStr.split('-').map(Number)
  return {
    start: new Date(y, m - 1, 1, 0, 0, 0, 0).toISOString(),
    end:   new Date(y, m,     0, 23, 59, 59, 999).toISOString(),
  }
}

function StatCard({ label, value, sub }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-100 p-4">
      <p className="text-xs font-medium text-gray-400 mb-1">{label}</p>
      <p className="text-xl font-bold text-gray-900">{value}</p>
      {sub && <p className="text-xs text-gray-400 mt-0.5">{sub}</p>}
    </div>
  )
}

const CHART_ORANGE = '#f97316'

export default function MonthlyReportsPage() {
  const [month,    setMonth]    = useState(currentMonth)
  const [receipts, setReceipts] = useState([])
  const [loading,  setLoading]  = useState(true)

  const fetchData = useCallback(async (m) => {
    setLoading(true)
    const { start, end } = monthRange(m)
    const { data } = await supabase
      .from('receipts')
      .select('id, grand_total, subtotal, discount_amount, tax_amount, service_charge, created_at')
      .gte('created_at', start)
      .lte('created_at', end)
      .order('created_at', { ascending: true })
    setReceipts(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchData(month) }, [month, fetchData])

  const stats = useMemo(() => {
    const total    = receipts.reduce((s, r) => s + Number(r.grand_total ?? 0), 0)
    const count    = receipts.length
    const discount = receipts.reduce((s, r) => s + Number(r.discount_amount ?? 0), 0)
    const tax      = receipts.reduce((s, r) => s + Number(r.tax_amount ?? 0), 0)
    const sc       = receipts.reduce((s, r) => s + Number(r.service_charge ?? 0), 0)
    return { total, count, avg: count ? total / count : 0, discount, tax, sc }
  }, [receipts])

  const dailyData = useMemo(() => {
    const [y, m] = month.split('-').map(Number)
    const daysInMonth = new Date(y, m, 0).getDate()
    const days = Array.from({ length: daysInMonth }, (_, i) => ({
      day:     String(i + 1),
      revenue: 0,
      orders:  0,
    }))
    receipts.forEach(r => {
      const idx = new Date(r.created_at).getDate() - 1
      if (idx >= 0 && idx < days.length) {
        days[idx].revenue += Number(r.grand_total ?? 0)
        days[idx].orders  += 1
      }
    })
    return days
  }, [receipts, month])

  const bestDay = useMemo(() => {
    const best = dailyData.reduce((a, b) => b.revenue > a.revenue ? b : a, dailyData[0] ?? null)
    return best?.revenue > 0 ? best : null
  }, [dailyData])

  const [y, m] = month.split('-').map(Number)
  const monthLabel = new Date(y, m - 1, 1).toLocaleDateString('en-LK', { year: 'numeric', month: 'long' })

  return (
    <CashierLayout>
      <div className="max-w-4xl">

        <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Monthly Report</h1>
            <p className="text-sm text-gray-500 mt-0.5">{monthLabel}</p>
          </div>
          <input
            type="month"
            value={month}
            max={currentMonth()}
            onChange={e => e.target.value && setMonth(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white"
          />
        </div>

        {loading ? <InlineLoader /> : (
          <>
            {/* KPI cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              <StatCard label="Total Revenue"  value={formatCurrency(stats.total)} />
              <StatCard label="Orders Billed"  value={stats.count} />
              <StatCard label="Avg Bill Value" value={formatCurrency(stats.avg)} />
              <StatCard label="Discounts Given" value={formatCurrency(stats.discount)} />
              <StatCard label="Tax Collected"   value={formatCurrency(stats.tax)} />
              <StatCard
                label="Best Day"
                value={bestDay ? `Day ${bestDay.day}` : '—'}
                sub={bestDay ? formatCurrency(bestDay.revenue) : undefined}
              />
            </div>

            {/* Daily revenue chart */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5">
              <p className="text-sm font-semibold text-gray-700 mb-4">Daily Revenue — {monthLabel}</p>
              {receipts.length === 0 ? (
                <p className="text-center text-gray-400 text-sm py-8">No bills recorded for this month.</p>
              ) : (
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={dailyData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                    <XAxis
                      dataKey="day"
                      tick={{ fontSize: 9, fill: '#9ca3af' }}
                      tickLine={false}
                      axisLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 10, fill: '#9ca3af' }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={v => v === 0 ? '' : `${(v / 1000).toFixed(0)}k`}
                      width={32}
                    />
                    <Tooltip
                      formatter={val => [formatCurrency(val), 'Revenue']}
                      labelFormatter={d => `Day ${d}`}
                      contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }}
                    />
                    <Bar dataKey="revenue" fill={CHART_ORANGE} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </>
        )}
      </div>
    </CashierLayout>
  )
}
