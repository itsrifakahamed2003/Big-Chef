import { useState, useMemo } from 'react'
import { useParams, useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../../context/AuthContext'
import { useOrderDetail } from '../../hooks/useOrders'
import { useSettings } from '../../hooks/useSettings'
import { calculateBill, calculateChange } from '../../utils/billingCalculator'
import { formatCurrency } from '../../utils/formatCurrency'
import { supabase } from '../../lib/supabaseClient'
import { useToast } from '../../context/ToastContext'
import CashierLayout from '../../components/common/CashierLayout'
import { InlineLoader } from '../../components/common/LoadingSpinner'

export default function PaymentConfirmPage() {
  const { id }       = useParams()
  const navigate     = useNavigate()
  const location     = useLocation()
  const { profile }  = useAuth()
  const toast        = useToast()

  const stateData = location.state ?? {}
  const { order, loading: orderLoading } = useOrderDetail(id)
  const { settings, loading: settingsLoading } = useSettings()

  const [cashRaw, setCashRaw]       = useState('')
  const [confirming, setConfirming] = useState(false)

  // Use bill from nav state if available; fall back to recalculating
  const bill = useMemo(() => {
    if (stateData.bill) return stateData.bill
    if (!order?.order_items || !settings) return null
    return calculateBill({
      items:                order.order_items,
      discountType:         stateData.discountType ?? 'fixed',
      discountValue:        stateData.discountValue ?? 0,
      taxPercent:           Number(settings.tax_percent),
      serviceChargePercent: Number(settings.service_charge_percent),
    })
  }, [stateData, order, settings])

  const cashReceived = Number(cashRaw) || 0
  const change       = bill ? calculateChange(cashReceived, bill.grandTotal) : 0
  const insufficient = cashReceived > 0 && cashReceived < (bill?.grandTotal ?? 0)

  const loading = orderLoading || settingsLoading

  const confirmPayment = async () => {
    if (!bill || !order) return
    setConfirming(true)

    // Atomic race-condition guard: only update if still 'served'
    const { data: updated, error: updateErr } = await supabase
      .from('orders')
      .update({ status: 'paid' })
      .eq('id', id)
      .eq('status', 'served')
      .select('id')

    if (updateErr || !updated?.length) {
      toast.error('Order was not in "served" state — may already be billed.')
      setConfirming(false)
      const { data: existing } = await supabase
        .from('receipts').select('id').eq('order_id', id).maybeSingle()
      if (existing) navigate(`/cashier/order/${id}/receipt`, { replace: true })
      return
    }

    const taxPercent = stateData.taxPercent          ?? Number(settings?.tax_percent ?? 0)
    const scPercent  = stateData.serviceChargePercent ?? Number(settings?.service_charge_percent ?? 0)

    const { error: receiptErr } = await supabase.from('receipts').insert({
      order_id:               id,
      cashier_id:             profile.id,
      subtotal:               bill.subtotal,
      discount_amount:        bill.discountAmount,
      tax_percent:            taxPercent,
      tax_amount:             bill.taxAmount,
      service_charge_percent: scPercent,
      service_charge:         bill.serviceCharge,
      grand_total:            bill.grandTotal,
      cash_received:          cashReceived > 0 ? cashReceived : null,
      change_given:           cashReceived > 0 ? change       : null,
      payment_method:         'cash',
    })

    if (receiptErr) {
      toast.error('Failed to save receipt — payment rolled back.')
      await supabase.from('orders').update({ status: 'served' }).eq('id', id).eq('status', 'paid')
      setConfirming(false)
      return
    }

    // Move to completed — triggers free_table_on_close to release the table
    await supabase.from('orders').update({ status: 'completed' }).eq('id', id).eq('status', 'paid')

    await supabase.from('audit_logs').insert({
      user_id:     profile.id,
      action:      'payment_confirmed',
      entity_type: 'order',
      entity_id:   id,
      new_value:   { grand_total: bill.grandTotal, cash_received: cashReceived, change },
    })

    toast.success('Payment confirmed!')
    navigate(`/cashier/order/${id}/receipt`, { replace: true })
  }

  if (loading) return <CashierLayout><InlineLoader /></CashierLayout>

  if (!order || !bill) {
    return (
      <CashierLayout>
        <div className="max-w-lg mx-auto p-2">
          <p className="text-gray-500 mb-3">Billing data missing.</p>
          <button
            onClick={() => navigate(`/cashier/order/${id}/bill`)}
            className="text-accent-600 underline text-sm"
          >
            ← Go back to Generate Bill
          </button>
        </div>
      </CashierLayout>
    )
  }

  const orderLabel = order.order_type === 'dine_in'
    ? `Table ${order.tables?.table_number ?? order.table_id}`
    : `Token ${order.token_number}`

  return (
    <CashierLayout>
      <div className="max-w-lg mx-auto">

        <button
          onClick={() => navigate(`/cashier/order/${id}/bill`)}
          className="flex items-center gap-1 text-sm text-gray-500 mb-5 hover:text-gray-700"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back to Bill
        </button>

        <h1 className="text-xl font-bold text-gray-900 mb-0.5">Confirm Payment</h1>
        <p className="text-sm text-gray-500 mb-6">{orderLabel}</p>

        {/* Grand total hero */}
        <div className="bg-accent-50 border border-accent-200 rounded-2xl p-6 text-center mb-6">
          <p className="text-sm font-medium text-accent-600 mb-1">Grand Total</p>
          <p className="text-5xl font-bold text-accent-700 tracking-tight">{formatCurrency(bill.grandTotal)}</p>
          {(bill.discountAmount > 0 || bill.taxAmount > 0 || bill.serviceCharge > 0) && (
            <div className="mt-3 space-y-0.5 text-xs text-accent-500">
              {bill.discountAmount > 0 && <p>Discount −{formatCurrency(bill.discountAmount)}</p>}
              {bill.taxAmount > 0 && <p>Tax {formatCurrency(bill.taxAmount)}</p>}
              {bill.serviceCharge > 0 && <p>Service charge {formatCurrency(bill.serviceCharge)}</p>}
            </div>
          )}
        </div>

        {/* Cash received */}
        <div className="bg-white rounded-2xl border border-gray-100 p-4 mb-4">
          <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">
            Cash Received (Rs.) — leave empty for exact payment
          </label>
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder={bill.grandTotal.toFixed(2)}
            value={cashRaw}
            onChange={e => setCashRaw(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && !insufficient && !confirming && confirmPayment()}
            className="w-full px-4 py-3 text-2xl font-bold border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-accent-500 text-right tabular-nums"
            autoFocus
          />
          {insufficient && (
            <p className="text-xs text-red-500 mt-2 font-medium">
              Insufficient — short by {formatCurrency(bill.grandTotal - cashReceived)}
            </p>
          )}
        </div>

        {/* Change due */}
        {cashReceived > 0 && !insufficient && (
          <div className="bg-green-50 border border-green-200 rounded-2xl p-4 mb-6 flex justify-between items-center">
            <span className="text-sm font-semibold text-green-700">Change to return</span>
            <span className="text-2xl font-bold text-green-700">{formatCurrency(change)}</span>
          </div>
        )}

        {cashReceived === 0 && (
          <div className="mb-6" />
        )}

        <button
          onClick={confirmPayment}
          disabled={confirming || insufficient}
          className="w-full py-4 bg-green-500 hover:bg-green-600 disabled:bg-gray-200 disabled:text-gray-400 text-white font-bold rounded-2xl transition-colors text-base"
        >
          {confirming ? 'Processing…' : 'Confirm Payment ✓'}
        </button>
      </div>
    </CashierLayout>
  )
}
