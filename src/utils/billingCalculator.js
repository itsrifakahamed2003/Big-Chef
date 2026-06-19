export function calculateBill({
  items,
  discountType = 'fixed',
  discountValue = 0,
  taxPercent = 0,
  serviceChargePercent = 0,
}) {
  const subtotal = items.reduce(
    (sum, item) => sum + Number(item.unit_price) * Number(item.quantity),
    0
  )

  let discountAmount =
    discountType === 'percent'
      ? (subtotal * Number(discountValue)) / 100
      : Number(discountValue)

  discountAmount = Math.min(discountAmount, subtotal)

  const taxableBase = subtotal - discountAmount
  const taxAmount = (taxableBase * Number(taxPercent)) / 100
  const serviceCharge = (taxableBase * Number(serviceChargePercent)) / 100
  const grandTotal = Math.max(0, taxableBase + taxAmount + serviceCharge)

  return {
    subtotal:       Math.round(subtotal       * 100) / 100,
    discountAmount: Math.round(discountAmount * 100) / 100,
    taxAmount:      Math.round(taxAmount      * 100) / 100,
    serviceCharge:  Math.round(serviceCharge  * 100) / 100,
    grandTotal:     Math.round(grandTotal     * 100) / 100,
    taxableBase:    Math.round(taxableBase    * 100) / 100,
  }
}

export function calculateChange(cashReceived, grandTotal) {
  return Math.max(0, Math.round((Number(cashReceived) - Number(grandTotal)) * 100) / 100)
}
