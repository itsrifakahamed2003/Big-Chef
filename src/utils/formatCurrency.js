export function formatCurrency(amount) {
  const num = Number(amount)
  if (isNaN(num)) return 'Rs. 0.00'
  return `Rs. ${num.toLocaleString('en-LK', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}
