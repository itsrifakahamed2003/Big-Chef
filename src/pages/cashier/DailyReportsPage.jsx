import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
} from 'recharts'
import { supabase } from '../../lib/supabaseClient'
import { formatCurrency } from '../../utils/formatCurrency'
import CashierLayout from '../../components/common/CashierLayout'
import { InlineLoader } from '../../components/common/LoadingSpinner'

function todayStr() {
  return new Date().toISOString().slice(0, 10)
}

function dayRange(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number)
  return {
    start: new Date(y, m - 1, d, 0, 0, 0, 0).toISOString(),
    end:   new Date(y, m - 1, d, 23, 59, 59, 999).toISOString(),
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

export default function DailyReportsPage() {
  const [date,     setDate]     = useState(todayStr)
  const [receipts, setReceipts] = useState([])
  const [topItems, setTopItems] = useState([])
  const [loading,  setLoading]  = useState(true)

  const fetchData = useCallback(async (d) => {
    setLoading(true)
    const { start, end } = dayRange(d)

    const { data: rData } = await supabase
      .from('receipts')
      .select('id, order_id, grand_total, subtotal, discount_amount, tax_amount, service_charge, created_at')
      .gte('created_at', start)
      .lte('created_at', end)
      .order('created_at', { ascending: true })

    const receiptsArr = rData ?? []
    setReceipts(receiptsArr)

    if (receiptsArr.length > 0) {
      const orderIds = receiptsArr.map(r => r.order_id)
      const { data: oiData } = await supabase
        .from('order_items')
        .select('quantity, menu_items(name)')
        .in('order_id', orderIds)

      const itemMap = {}
      ;(oiData ?? []).forEach(oi => {
        const name = oi.menu_items?.name ?? 'Unknown'
        itemMap[name] = (itemMap[name] ?? 0) + (Number(oi.quantity) || 1)
      })
      setTopItems(
        Object.entries(itemMap)
          .map(([name, qty]) => ({ name, qty }))
          .sort((a, b) => b.qty - a.qty)
          .slice(0, 8)
      )
    } else {
      setTopItems([])
    }

    setLoading(false)
  }, [])

  useEffect(() => { fetchData(date) }, [date, fetchData])

  const stats = useMemo(() => {
    const total    = receipts.reduce((s, r) => s + Number(r.grand_total ?? 0), 0)
    const count    = receipts.length
    const discount = receipts.reduce((s, r) => s + Number(r.discount_amount ?? 0), 0)
    const tax      = receipts.reduce((s, r) => s + Number(r.tax_amount ?? 0), 0)
    const sc       = receipts.reduce((s, r) => s + Number(r.service_charge ?? 0), 0)
    return { total, count, avg: count ? total / count : 0, discount, tax, sc }
  }, [receipts])

  const hourlyData = useMemo(() => {
    const hours = Array.from({ length: 24 }, (_, i) => ({
      hour: `${String(i).padStart(2, '0')}`,
      revenue: 0,
    }))
    receipts.forEach(r => {
      const h = new Date(r.created_at).getHours()
      hours[h].revenue += Number(r.grand_total ?? 0)
    })
    return hours.slice(6, 23)
  }, [receipts])

  const dateLabel = date
    ? new Date(date + 'T12:00:00').toLocaleDateString('en-LK', {
        weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
      })
    : ''

  return (
    <CashierLayout>
      <div className="max-w-4xl">

        <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">Daily Report</h1>
            <p className="text-sm text-gray-500 mt-0.5">{dateLabel}</p>
          </div>
          <input
            type="date"
            value={date}
            max={todayStr()}
            onChange={e => e.target.value && setDate(e.target.value)}
            className="px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white"
          />
        </div>

        {loading ? <InlineLoader /> : (
          <>
            {/* KPI cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-6">
              <StatCard label="Total Revenue"  value={formatCurrency(stats.total)} />
              <StatCard label="Orders Billed"  value={stats.count} sub={stats.count === 0 ? 'No bills today' : undefined} />
              <StatCard label="Avg Bill Value" value={formatCurrency(stats.avg)} />
              <StatCard label="Discounts Given" value={formatCurrency(stats.discount)} />
              <StatCard label="Tax Collected"   value={formatCurrency(stats.tax)} />
              <StatCard label="Service Charge"  value={formatCurrency(stats.sc)} />
            </div>

            {/* Hourly revenue chart */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-5">
              <p className="text-sm font-semibold text-gray-700 mb-4">Revenue by Hour</p>
              {receipts.length === 0 ? (
                <p className="text-center text-gray-400 text-sm py-8">No bills recorded for this date.</p>
              ) : (
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={hourlyData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" vertical={false} />
                    <XAxis
                      dataKey="hour"
                      tick={{ fontSize: 10, fill: '#9ca3af' }}
                      tickLine={false}
                      axisLine={false}
                      tickFormatter={h => `${h}:00`}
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
                      labelFormatter={h => `${h}:00`}
                      contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }}
                    />
                    <Bar dataKey="revenue" fill={CHART_ORANGE} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* Top items chart */}
            <div className="bg-white rounded-2xl border border-gray-100 p-5">
              <p className="text-sm font-semibold text-gray-700 mb-4">Top Items Ordered</p>
              {topItems.length === 0 ? (
                <p className="text-center text-gray-400 text-sm py-6">No order data available.</p>
              ) : (
                <ResponsiveContainer width="100%" height={topItems.length * 38 + 16}>
                  <BarChart
                    data={topItems}
                    layout="vertical"
                    margin={{ top: 0, right: 24, left: 0, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#f3f4f6" horizontal={false} />
                    <XAxis type="number" tick={{ fontSize: 10, fill: '#9ca3af' }} tickLine={false} axisLine={false} allowDecimals={false} />
                    <YAxis
                      dataKey="name"
                      type="category"
                      tick={{ fontSize: 11, fill: '#374151' }}
                      tickLine={false}
                      axisLine={false}
                      width={130}
                    />
                    <Tooltip
                      formatter={val => [val, 'Qty']}
                      contentStyle={{ fontSize: 12, borderRadius: 8, border: '1px solid #e5e7eb' }}
                    />
                    <Bar dataKey="qty" fill={CHART_ORANGE} radius={[0, 4, 4, 0]} />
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
