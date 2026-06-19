import { useState, useEffect, useCallback, useMemo, useRef, forwardRef } from 'react'
import { useReactToPrint } from 'react-to-print'
import { supabase } from '../../lib/supabaseClient'
import { formatCurrency } from '../../utils/formatCurrency'
import { formatDateTime } from '../../utils/dateHelpers'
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

export default function EndOfDayReportPage() {
  const [date,     setDate]     = useState(todayStr)
  const [receipts, setReceipts] = useState([])
  const [loading,  setLoading]  = useState(true)
  const printRef = useRef(null)

  const print = useReactToPrint({
    contentRef: printRef,
    documentTitle: `EOD-${date}`,
  })

  const fetchData = useCallback(async (d) => {
    setLoading(true)
    const { start, end } = dayRange(d)
    const { data } = await supabase
      .from('receipts')
      .select(`
        id, order_id, grand_total, subtotal, discount_amount,
        tax_amount, service_charge, cash_received, change_given, created_at,
        orders(order_type, token_number, tables(table_number))
      `)
      .gte('created_at', start)
      .lte('created_at', end)
      .order('created_at', { ascending: true })
    setReceipts(data ?? [])
    setLoading(false)
  }, [])

  useEffect(() => { fetchData(date) }, [date, fetchData])

  const totals = useMemo(() => ({
    revenue:  receipts.reduce((s, r) => s + Number(r.grand_total    ?? 0), 0),
    subtotal: receipts.reduce((s, r) => s + Number(r.subtotal       ?? 0), 0),
    discount: receipts.reduce((s, r) => s + Number(r.discount_amount ?? 0), 0),
    tax:      receipts.reduce((s, r) => s + Number(r.tax_amount     ?? 0), 0),
    sc:       receipts.reduce((s, r) => s + Number(r.service_charge ?? 0), 0),
    count:    receipts.length,
  }), [receipts])

  const dateLabel = new Date(date + 'T12:00:00').toLocaleDateString('en-LK', {
    weekday: 'long', year: 'numeric', month: 'long', day: 'numeric',
  })

  return (
    <CashierLayout>
      <div className="max-w-2xl">

        <div className="flex items-center justify-between mb-5 flex-wrap gap-3">
          <div>
            <h1 className="text-xl font-bold text-gray-900">End-of-Day Report</h1>
            <p className="text-sm text-gray-500 mt-0.5">{dateLabel}</p>
          </div>
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={date}
              max={todayStr()}
              onChange={e => e.target.value && setDate(e.target.value)}
              className="px-3 py-2 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white"
            />
            <button
              onClick={print}
              disabled={receipts.length === 0 || loading}
              className="flex items-center gap-2 px-4 py-2 bg-accent-500 hover:bg-accent-600 disabled:bg-gray-100 disabled:text-gray-400 text-white text-sm font-semibold rounded-xl transition-colors"
            >
              <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
              </svg>
              Print
            </button>
          </div>
        </div>

        {loading ? <InlineLoader /> : (
          <EODDocument
            ref={printRef}
            receipts={receipts}
            totals={totals}
            dateLabel={dateLabel}
          />
        )}
      </div>
    </CashierLayout>
  )
}

const EODDocument = forwardRef(function EODDocument({ receipts, totals, dateLabel }, ref) {
  if (receipts.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-gray-100 p-8 text-center">
        <p className="text-gray-400 text-sm">No bills recorded for {dateLabel}.</p>
      </div>
    )
  }

  return (
    <div ref={ref} className="print:text-black print:bg-white">

      {/* Print-only header */}
      <div className="hidden print:block text-center mb-6 border-b pb-4">
        <p className="text-xl font-bold">Big Chef Restaurant</p>
        <p className="text-sm font-semibold mt-1">End-of-Day Report</p>
        <p className="text-sm">{dateLabel}</p>
        <p className="text-xs text-gray-500 mt-1">
          Printed: {new Date().toLocaleString('en-LK')}
        </p>
      </div>

      {/* Summary box */}
      <div className="bg-white rounded-2xl border border-gray-100 p-5 mb-4 print:border-none print:rounded-none print:p-0 print:mb-6">
        <p className="text-sm font-bold text-gray-700 mb-3 print:text-base print:border-b print:pb-1">Summary</p>
        <div className="space-y-2">
          <SummaryRow label="Gross Subtotal" value={formatCurrency(totals.subtotal)} />
          {totals.discount > 0 && (
            <SummaryRow label="Total Discounts" value={`−${formatCurrency(totals.discount)}`} red />
          )}
          {totals.sc > 0 && (
            <SummaryRow label="Service Charge" value={formatCurrency(totals.sc)} />
          )}
          {totals.tax > 0 && (
            <SummaryRow label="Tax Collected" value={formatCurrency(totals.tax)} />
          )}
          <div className="border-t border-gray-100 pt-2 mt-1 print:border-black">
            <SummaryRow
              label={`Net Revenue (${totals.count} bill${totals.count !== 1 ? 's' : ''})`}
              value={formatCurrency(totals.revenue)}
              bold
            />
          </div>
        </div>
      </div>

      {/* Receipt list */}
      <div className="bg-white rounded-2xl border border-gray-100 overflow-hidden print:border-none print:rounded-none">
        <div className="px-4 py-3 border-b border-gray-100 print:border-gray-300">
          <p className="text-sm font-bold text-gray-700">Receipts ({totals.count})</p>
        </div>
        <div className="divide-y divide-gray-50 print:divide-gray-200">
          {receipts.map((r, i) => {
            const o = r.orders
            const label = o?.order_type === 'dine_in'
              ? `Table ${o?.tables?.table_number ?? '?'}`
              : `Token ${o?.token_number ?? '?'}`
            const time = formatDateTime(r.created_at)
            return (
              <div key={r.id} className="flex items-center px-4 py-2.5 text-sm gap-3">
                <span className="text-gray-300 text-xs w-5 shrink-0">{i + 1}</span>
                <span className="flex-1 text-gray-700 font-medium">{label}</span>
                <span className="text-gray-400 text-xs hidden sm:block">{time}</span>
                <span className="font-semibold text-gray-900 tabular-nums">
                  {formatCurrency(r.grand_total)}
                </span>
              </div>
            )
          })}
        </div>
      </div>

    </div>
  )
})

function SummaryRow({ label, value, bold, red }) {
  return (
    <div className="flex justify-between items-center text-sm">
      <span className={bold ? 'font-bold text-gray-900' : 'text-gray-600'}>{label}</span>
      <span className={`tabular-nums ${bold ? 'font-bold text-gray-900' : red ? 'text-red-500' : 'text-gray-700'}`}>
        {value}
      </span>
    </div>
  )
}
