import { audit, markets, rates, sample } from './audit.js'

const preview = document.querySelector('#receipt-preview')
const { rows, counts } = audit(sample())
const fields = Object.fromEntries(
  ['buyer', 'total', 'excluded', 'units-label', 'verified', 'paid', 'credit', 'remaining', 'net']
    .map(name => [name, document.getElementById('receipt-' + name)])
)
const openSample = document.querySelector('#open-sample')
const number = new Intl.NumberFormat('en-US')

function updateReceipt() {
  const currency = preview.elements.currency.value
  const rate = rates[currency]
  const amount = counts.verified * rate
  const reopened = preview.elements.reopened.checked
  const credit = reopened ? -rate : 0
  const format = new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency,
  })
  const money = cents => format.format(cents / 100)

  fields.buyer.textContent = markets[currency].name
  fields.total.textContent = number.format(rows.length)
  fields.excluded.textContent = number.format(rows.length - counts.verified)
  fields['units-label'].textContent = 'Verified × ' + money(rate)
  fields.verified.textContent = number.format(counts.verified)
  fields.paid.textContent = money(amount)
  fields.credit.textContent = money(credit)
  fields.remaining.textContent = number.format(counts.verified - Number(reopened))
  fields.net.value = money(amount + credit)
  openSample.href = '/app?demo=' + currency
}

preview.addEventListener('change', updateReceipt)
updateReceipt()
