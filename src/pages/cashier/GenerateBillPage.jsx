import { useState, useMemo } from 'react'
import { useParams, useNavigate } from 'react-router-dom'
import { useOrderDetail } from '../../hooks/useOrders'
import { useSettings } from '../../hooks/useSettings'
import { calculateBill } from '../../utils/billingCalculator'
import { formatCurrency } from '../../utils/formatCurrency'
import { formatDateTime } from '../../utils/dateHelpers'
import CashierLayout from '../../components/common/CashierLayout'
import { InlineLoader } from '../../components/common/LoadingSpinner'

export default function GenerateBillPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { order, loading: orderLoading } = useOrderDetail(id)
  const { settings, loading: settingsLoading } = useSettings()

  const [discountType, setDiscountType] = useState('none')
  const [discountRaw, setDiscountRaw] = useState('')

  const discountValue        = Number(discountRaw) || 0
  const effectiveType        = discountType === 'none' ? 'fixed' : discountType
  const effectiveValue       = discountType === 'none' ? 0 : discountValue

  const bill = useMemo(() => {
    if (!order?.order_items || !settings) return null
    return calculateBill({
      items: order.order_items,
      discountType:          effectiveType,
      discountValue:         effectiveValue,
      taxPercent:            Number(settings.tax_percent),
      serviceChargePercent:  Number(settings.service_charge_percent),
    })
  }, [order, settings, effectiveType, effectiveValue])

  const loading = orderLoading || settingsLoading

  if (loading) return <CashierLayout><InlineLoader /></CashierLayout>
  if (!order) return <CashierLayout><p className="p-6 text-gray-500">Order not found.</p></CashierLayout>

  if (order.status !== 'served') {
    return (
      <CashierLayout>
        <div className="max-w-lg mx-auto">
          <p className="text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-4">
            This order cannot be billed — current status: <strong>{order.status}</strong>
          </p>
          {['paid', 'completed'].includes(order.status) ? (
            <button onClick={() => navigate(`/cashier/order/${id}/receipt`)} className="text-accent-600 text-sm underline">
              View Receipt →
            </button>
          ) : (
            <button onClick={() => navigate('/cashier')} className="text-gray-500 text-sm underline">
              ← Back to Billing
            </button>
          )}
        </div>
      </CashierLayout>
    )
  }

  const orderLabel = order.order_type === 'dine_in'
    ? `Table ${order.tables?.table_number ?? order.table_id}`
    : `Token ${order.token_number}`

  const invalidDiscount = discountType !== 'none' && discountValue <= 0

  const proceed = () => {
    navigate(`/cashier/order/${id}/payment`, {
      state: {
        bill,
        discountType:          effectiveType,
        discountValue:         effectiveValue,
        taxPercent:            Number(settings.tax_percent),
        serviceChargePercent:  Number(settings.service_charge_percent),
      },
    })
  }

  return (
    <CashierLayout>
      <div className="max-w-lg mx-auto">

        <button
          onClick={() => navigate('/cashier')}
          className="flex items-center gap-1 text-sm text-gray-500 mb-5 hover:text-gray-700"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
          </svg>
          Back
        </button>

        <h1 className="text-xl font-bold text-gray-900 mb-0.5">Generate Bill</h1>
        <p className="text-sm text-gray-500 mb-6">{orderLabel} · {formatDateTime(order.created_at)}</p>

        {/* Items */}
        <div className="bg-white rounded-2xl border border-gray-100 mb-4 overflow-hidden">
          <div className="px-4 py-3 border-b border-gray-50">
            <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Order Items</p>
          </div>
          {order.order_items?.map(item => (
            <div key={item.id} className="flex justify-between items-center px-4 py-3 border-b border-gray-50 last:border-0">
              <div>
                <p className="text-sm font-medium text-gray-800">{item.menu_items?.name}</p>
                <p className="text-xs text-gray-400">{item.quantity} × {formatCurrency(item.unit_price)}</p>
              </div>
              <p className="text-sm font-semibold text-gray-900">{formatCurrency(item.unit_price * item.quantity)}</p>
            </div>
          ))}
          <div className="flex justify-between px-4 py-3 bg-gray-50">
            <span className="text-sm font-semibold text-gray-700">Subtotal</span>
            <span className="text-sm font-bold text-gray-900">{formatCurrency(bill?.subtotal ?? 0)}</span>
          </div>
        </div>

        {/* Discount */}
        <div className="bg-white rounded-2xl border border-gray-100 mb-4 p-4">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Discount</p>
          <div className="flex gap-2">
            <select
              value={discountType}
              onChange={e => { setDiscountType(e.target.value); setDiscountRaw('') }}
              className="flex-1 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 bg-white"
            >
              <option value="none">No discount</option>
              <option value="fixed">Fixed amount (Rs.)</option>
              <option value="percent">Percentage (%)</option>
            </select>
            {discountType !== 'none' && (
              <input
                type="number"
                min="0"
                step="0.01"
                placeholder="0.00"
                value={discountRaw}
                onChange={e => setDiscountRaw(e.target.value)}
                className="w-28 px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-accent-500 text-right"
                autoFocus
              />
            )}
          </div>
          {discountType !== 'none' && bill?.discountAmount > 0 && (
            <p className="text-xs text-green-600 mt-2 font-medium">
              Discount applied: −{formatCurrency(bill.discountAmount)}
            </p>
          )}
        </div>

        {/* Bill breakdown */}
        {bill && (
          <div className="bg-white rounded-2xl border border-gray-100 mb-6 overflow-hidden">
            <div className="px-4 py-3 border-b border-gray-50">
              <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider">Bill Summary</p>
            </div>
            <div className="px-4 py-3 space-y-2.5">
              <BillRow label="Subtotal" value={formatCurrency(bill.subtotal)} />
              {bill.discountAmount > 0 && (
                <BillRow
                  label={`Discount (${discountType === 'percent' ? `${discountValue}%` : 'fixed'})`}
                  value={`−${formatCurrency(bill.discountAmount)}`}
                  accent="text-green-600"
                />
              )}
              {bill.discountAmount > 0 && (
                <BillRow label="Taxable Amount" value={formatCurrency(bill.taxableBase)} />
              )}
              {Number(settings.tax_percent) > 0 && (
                <BillRow label={`Tax (${settings.tax_percent}%)`} value={formatCurrency(bill.taxAmount)} />
              )}
              {Number(settings.service_charge_percent) > 0 && (
                <BillRow label={`Service Charge (${settings.service_charge_percent}%)`} value={formatCurrency(bill.serviceCharge)} />
              )}
            </div>
            <div className="flex justify-between items-center px-4 py-3 bg-gray-50">
              <span className="font-bold text-gray-900">Grand Total</span>
              <span className="text-xl font-bold text-accent-600">{formatCurrency(bill.grandTotal)}</span>
            </div>
          </div>
        )}

        <button
          onClick={proceed}
          disabled={!bill || invalidDiscount}
          className="w-full py-4 bg-accent-500 hover:bg-accent-600 disabled:bg-gray-200 disabled:text-gray-400 text-white font-bold rounded-2xl transition-colors text-base"
        >
          Proceed to Payment →
        </button>
      </div>
    </CashierLayout>
  )
}

function BillRow({ label, value, accent = '' }) {
  return (
    <div className="flex justify-between text-sm">
      <span className="text-gray-500">{label}</span>
      <span className={`font-semibold text-gray-800 ${accent}`}>{value}</span>
    </div>
  )
}
