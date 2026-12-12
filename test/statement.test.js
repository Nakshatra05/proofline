import test from 'node:test'
import assert from 'node:assert/strict'
import { audit, markets, sample } from '../public/audit.js'
import { buyerStatement, standaloneStatement } from '../public/statement.js'

const batch = audit(sample(), 'eur')

test('buyer statement reflects the Stripe credit and shows the reconciled units', () => {
  const invoice = {
    status: 'paid',
    number: 'PL-001',
    metered: 975,
    hash: 'known-digest',
    url: 'https://example.com/private-hosted-invoice',
    token: 'private-session-token',
    credits: [{ amount: 115, row: '8454' }],
  }
  const html = standaloneStatement(buyerStatement(batch, invoice, markets.eur))

  assert.match(html, /Linden Studio/)
  assert.match(html, /Remaining billable resolutions<\/dt><dd>975/)
  assert.match(html, /Credits issued<\/dt><dd>-€1\.15/)
  assert.match(html, /Net billed<\/dt><dd>€1,121\.25/)
  assert.match(html, /Counts match/)
  assert.match(html, /known-digest/)
  assert.doesNotMatch(html, /8454|Olivia Bennett|I can log in again|private-hosted-invoice|private-session-token/)
})

test('buyer statement labels draft and simulated amounts accurately', () => {
  const draft = buyerStatement(batch, null, { name: '<Retailer>' })
  assert.match(draft, /Draft estimate/)
  assert.match(draft, /&lt;Retailer&gt;/)
  assert.match(draft, /Estimated amount<\/dt><dd>€1,122\.40/)
  assert.doesNotMatch(draft, /Stripe reconciliation/)

  const simulated = buyerStatement(batch, { sim: true, status: 'paid', credits: [] }, markets.eur)
  assert.match(simulated, /Local simulation/)
  assert.doesNotMatch(simulated, /Stripe reconciliation/)
})
