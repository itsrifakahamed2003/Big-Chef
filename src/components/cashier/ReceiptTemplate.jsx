import { forwardRef } from 'react'
import { formatCurrency } from '../../utils/formatCurrency'
import { formatDateTime } from '../../utils/dateHelpers'

/**
 * Printable receipt component.
 * Extension point: pass this ref to a thermal-printer SDK instead of react-to-print.
 */
const ReceiptTemplate = forwardRef(function ReceiptTemplate({ receipt, order, settings }, ref) {
  const orderLabel = order.order_type === 'dine_in'
    ? `Table ${order.tables?.table_number}`
    : `Token ${order.token_number}`

  const restaurantName = settings?.restaurant_name ?? 'Big Chef'
  const address        = settings?.address ?? ''
  const phone          = settings?.phone ?? ''

  return (
    <div
      ref={ref}
      className="bg-white rounded-2xl border border-gray-100 p-6 font-mono text-sm leading-relaxed print:border-0 print:shadow-none print:rounded-none print:p-0 print:text-xs"
    >
      {/* Header */}
      <div className="text-center mb-5">
        <p className="text-lg font-bold uppercase tracking-wide">{restaurantName}</p>
        {address && <p className="text-xs text-gray-500 mt-0.5">{address}</p>}
        {phone   && <p className="text-xs text-gray-500">{phone}</p>}
        <div className="border-b border-dashed border-gray-300 mt-4" />
      </div>

      {/* Order meta */}
      <div className="mb-4 space-y-0.5 text-xs text-gray-600">
        <div className="flex justify-between">
          <span>Order</span>
          <span>{orderLabel}</span>
        </div>
        {order.customer_name && (
          <div className="flex justify-between">
            <span>Customer</span>
            <span>{order.customer_name}</span>
          </div>
        )}
        <div className="flex justify-between">
          <span>Date</span>
          <span>{formatDateTime(receipt.created_at)}</span>
        </div>
        <div className="flex justify-between">
          <span>Receipt #</span>
          <span>{receipt.id}</span>
        </div>
      </div>

      <div className="border-b border-dashed border-gray-300 mb-4" />

      {/* Items */}
      <div className="mb-4 space-y-1.5">
        {order.order_items?.map(item => (
          <div key={item.id} className="flex justify-between text-xs">
            <span className="flex-1 mr-2">{item.menu_items?.name} × {item.quantity}</span>
            <span className="shrink-0">{formatCurrency(item.unit_price * item.quantity)}</span>
          </div>
        ))}
      </div>

      <div className="border-b border-dashed border-gray-300 mb-4" />

      {/* Totals */}
      <div className="space-y-1.5 text-xs mb-4">
        <ReceiptRow label="Subtotal" value={formatCurrency(receipt.subtotal)} />
        {Number(receipt.discount_amount) > 0 && (
          <ReceiptRow label="Discount" value={`−${formatCurrency(receipt.discount_amount)}`} />
        )}
        {Number(receipt.tax_amount) > 0 && (
          <ReceiptRow label={`Tax (${receipt.tax_percent}%)`} value={formatCurrency(receipt.tax_amount)} />
        )}
        {Number(receipt.service_charge) > 0 && (
          <ReceiptRow label={`Service Charge (${receipt.service_charge_percent}%)`} value={formatCurrency(receipt.service_charge)} />
        )}
      </div>

      <div className="border-b border-dashed border-gray-300 mb-3" />

      <div className="flex justify-between items-center font-bold text-base mb-3">
        <span>TOTAL</span>
        <span>{formatCurrency(receipt.grand_total)}</span>
      </div>

      {receipt.cash_received && (
        <div className="space-y-1 text-xs text-gray-600 mb-4">
          <ReceiptRow label="Cash" value={formatCurrency(receipt.cash_received)} />
          <ReceiptRow label="Change" value={formatCurrency(receipt.change_given ?? 0)} />
        </div>
      )}

      <div className="border-b border-dashed border-gray-300 mb-4" />

      <p className="text-center text-xs text-gray-400">Thank you for dining with us!</p>
    </div>
  )
})

export default ReceiptTemplate

function ReceiptRow({ label, value }) {
  return (
    <div className="flex justify-between">
      <span className="text-gray-500">{label}</span>
      <span>{value}</span>
    </div>
  )
}
