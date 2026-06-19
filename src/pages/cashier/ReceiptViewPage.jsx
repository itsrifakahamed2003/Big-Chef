import { useState, useEffect, useRef } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useReactToPrint } from 'react-to-print'
import { supabase } from '../../lib/supabaseClient'
import CashierLayout from '../../components/common/CashierLayout'
import ReceiptTemplate from '../../components/cashier/ReceiptTemplate'
import { InlineLoader } from '../../components/common/LoadingSpinner'

export default function ReceiptViewPage() {
  const { id }    = useParams()
  const navigate  = useNavigate()
  const printRef  = useRef(null)

  const [receipt,  setReceipt]  = useState(null)
  const [order,    setOrder]    = useState(null)
  const [settings, setSettings] = useState(null)
  const [loading,  setLoading]  = useState(true)

  const handlePrint = useReactToPrint({
    contentRef:    printRef,
    documentTitle: `Receipt-${id?.slice(-8) ?? 'unknown'}`,
  })

  useEffect(() => {
    const load = async () => {
      const [{ data: r }, { data: o }, { data: s }] = await Promise.all([
        supabase.from('receipts').select('*').eq('order_id', id).maybeSingle(),
        supabase.from('orders')
          .select('*, tables(table_number), order_items(*, menu_items(name))')
          .eq('id', id).single(),
        supabase.from('restaurant_settings').select('*').eq('id', 1).single(),
      ])
      setReceipt(r)
      setOrder(o)
      setSettings(s)
      setLoading(false)
    }
    load()
  }, [id])

  if (loading) return <CashierLayout><InlineLoader /></CashierLayout>

  if (!receipt || !order) {
    return (
      <CashierLayout>
        <div className="max-w-lg mx-auto">
          <p className="text-gray-500 mb-3">Receipt not found for this order.</p>
          <button
            onClick={() => navigate('/cashier')}
            className="text-accent-600 underline text-sm"
          >
            ← Back to Billing
          </button>
        </div>
      </CashierLayout>
    )
  }

  return (
    <CashierLayout>
      <div className="max-w-sm mx-auto">

        {/* Toolbar */}
        <div className="flex items-center justify-between mb-6">
          <button
            onClick={() => navigate('/cashier')}
            className="flex items-center gap-1 text-sm text-gray-500 hover:text-gray-700"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
            Back
          </button>

          <button
            onClick={handlePrint}
            className="flex items-center gap-2 px-4 py-2 bg-accent-500 hover:bg-accent-600 text-white text-sm font-semibold rounded-xl transition-colors"
          >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
            </svg>
            Print / Save PDF
          </button>
        </div>

        {/* Receipt */}
        <ReceiptTemplate
          ref={printRef}
          receipt={receipt}
          order={order}
          settings={settings}
        />
      </div>
    </CashierLayout>
  )
}
