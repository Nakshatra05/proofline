import { api } from './billing-client.js'

const review = location.hash.slice(1)
const example = !review && new URLSearchParams(location.search).get('example') === '1'
const $ = id => document.getElementById(id)
const report = $('report')
const refresh = $('refresh-review')
let current
let busy = false
window.addEventListener('hashchange', () => location.reload())

function write(id, value) {
  const element = $(id)
  if (element.textContent !== value) element.textContent = value
}

function render(data) {
  current = data
  const credited = data.state === 'credited'
  const requested = data.state === 'requested'
  const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: data.currency })
  const count = new Intl.NumberFormat('en-US')
  const money = minor => price.format(minor / 100)

  $('review-case').hidden = false
  $('meter-row').hidden = !credited
  report.hidden = example ? credited : data.state !== 'ready'
  write('buyer-name', data.buyer)
  write('case-name', 'Support case #' + data.row)
  write('invoice-name', 'Invoice ' + (data.invoiceNumber || 'record') + ' · ' + data.currency.toUpperCase())
  write('unit-price', money(data.unitAmount))
  write('original', money(data.paid))
  write('credit', money(data.creditAmount ? -data.creditAmount : 0))
  write('net', money(data.net))
  write('usage', data.metered === data.remaining ? count.format(data.remaining) + ' units matched' : 'Awaiting reconciliation')
  write('review-status', credited ? (example ? 'Example credit issued.' : 'Credit issued by the vendor.') : requested
    ? (example ? 'Example request awaiting approval.' : data.reviewOrigin === 'zendesk' ? 'Helpdesk update awaiting vendor review.' : 'Request sent to the vendor.')
    : 'Paid invoice case')
  write('report-title', credited ? 'This case was credited' : requested ? 'Waiting for vendor review' : 'Did the problem come back?')
  write('report-text', credited
    ? (example ? 'The example shows a ' + money(data.creditAmount) + ' Stripe credit.' : 'The vendor issued a ' + money(data.creditAmount) + ' credit through Stripe.')
    : requested ? (example ? 'Preview what happens after the provider approves the refund.' : 'The vendor can review the request and approve a refund.')
      : (example ? 'See what the buyer sees when a problem returns.' : 'Send this case to the vendor for refund review.'))
}

async function check(op = 'buyer_status') {
  if (busy || !review) return
  busy = true
  report.disabled = refresh.disabled = true
  $('review-error').hidden = true
  try {
    render(await api({ op, review }))
  } catch (error) {
    if (!current) write('review-status', '')
    write('review-error', error.message)
    $('review-error').hidden = false
  } finally {
    busy = false
    report.disabled = refresh.disabled = false
  }
}

if (example) {
  const sample = { buyer: 'Northstar Supply', currency: 'usd', row: '8454', invoiceNumber: 'Example',
    unitAmount: 125, paid: 122000, net: 122000, remaining: 976, metered: 976, creditAmount: 0, state: 'ready' }
  write('review-mode', 'Buyer preview')
  $('preview-note').hidden = false
  function show(data) {
    render(data)
    write('report', data.state === 'ready' ? 'Preview reopened case' : 'Preview approved refund')
  }
  show(sample)
  report.addEventListener('click', () => {
    if (current.state === 'ready') show({ ...sample, state: 'requested' })
    else show({ ...sample, state: 'credited', creditAmount: 125, net: 121875, remaining: 975, metered: 975 })
  })
  refresh.hidden = false
  write('refresh-review', 'Restart example')
  refresh.addEventListener('click', () => show(sample))
} else if (review) {
  refresh.hidden = false
  report.addEventListener('click', () => check('buyer_request'))
  refresh.addEventListener('click', () => check())
  check()
  setInterval(() => {
    if (!document.hidden && (current?.state === 'requested' ||
      (current?.state === 'credited' && current.metered !== current.remaining))) check()
  }, 12000)
} else {
  write('review-status', 'Open the complete case link from your vendor.')
}
