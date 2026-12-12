const escapeText = value => String(value).replace(/[&<>]/g, char => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
})[char])

export function buyerStatement(audit, invoice, buyer) {
  const number = new Intl.NumberFormat('en-US')
  const price = new Intl.NumberFormat('en-US', { style: 'currency', currency: audit.currency })
  const money = minor => price.format(minor / 100)
  const formatDate = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' })
  const date = time => formatDate.format(new Date(time))
  const row = (label, value) => `<div><dt>${label}</dt><dd>${value}</dd></div>`
  const total = audit.rows.length
  const verified = audit.counts.verified
  const credits = invoice?.credits ?? []
  const creditAmount = credits.reduce((sum, credit) => sum + credit.amount, 0)
  const remaining = verified - credits.length
  const paid = invoice?.status === 'paid'
  const state = !invoice ? 'Draft estimate' : paid ? 'Paid' : 'Awaiting payment'
  const mode = !invoice ? 'Invoice preview' : invoice.sim ? 'Local simulation' : 'Stripe sandbox'
  const balance = audit.total - creditAmount
  const meter = invoice?.metered

  return `<article class="statement-body">
    <header><strong>${state}</strong><span>${mode} · ${audit.currency.toUpperCase()}</span></header>
    <h2>${escapeText(buyer.name)}</h2>
    <p>${date(audit.rows.at(-1).time)} – ${date(audit.rows[0].time)} UTC${invoice?.number && !invoice.sim ? ' · Invoice '+escapeText(invoice.number) : ''}</p>
    <h3>How usage was counted</h3>
    <dl>
      ${row('Conversations reviewed', number.format(total))}
      ${row('Escalated to a human', number.format(audit.counts.handoff))}
      ${row('Duplicate cases', number.format(audit.counts.repeat))}
      ${row('Fix unconfirmed', number.format(audit.counts.review))}
      ${row('Verified resolutions', number.format(verified))}
      ${row('Reopened cases credited', number.format(credits.length))}
      ${row('Remaining billable resolutions', number.format(remaining))}
    </dl>
    <h3>What the buyer pays</h3>
    <dl>
      ${row('Agreed price per resolution', money(audit.rate))}
      ${row('Excluded from the bill', money((total - verified) * audit.rate))}
      ${row('Verified usage subtotal', money(audit.total))}
      ${row('Credits issued', money(creditAmount ? -creditAmount : 0))}
      ${row(paid ? 'Net billed' : invoice ? 'Amount due' : 'Estimated amount', money(balance))}
    </dl>
    ${invoice && !invoice.sim ? `<h3>Stripe reconciliation</h3>
    <dl>${row('Stripe meter', meter == null ? 'Waiting for Stripe' : number.format(meter))}
    ${row('Usage check', meter == null ? 'Pending' : meter === remaining ? 'Counts match' : 'Counts differ')}</dl>
    ${invoice.hash ? `<p>Invoice audit fingerprint</p><code>${escapeText(invoice.hash)}</code>` : ''}` : ''}
    <p class="statement-note">This statement summarizes the billing batch. It uses test data and omits conversation contents.</p>
  </article>`
}

export function standaloneStatement(contents) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Proofline buyer statement</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;padding:24px;background:#fffcf4;color:#151515;font:15px/1.55 system-ui,sans-serif}
  main{max-width:680px;margin:auto}
  h1{margin:0 0 18px;font-size:32px;line-height:1.2}
  .statement-body{padding:clamp(16px,4vw,28px);border:2px solid;border-radius:14px;background:white;box-shadow:5px 5px #151515}
  header{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:6px 16px}
  header strong{padding:2px 9px;border:1px solid;border-radius:5px;background:#bdfa65}
  h2{margin:14px 0 0}
  h3{margin:24px 0 8px}
  p,dl{margin:0}
  dl div{display:flex;justify-content:space-between;gap:12px;border-top:1px solid #d7d5ce;padding:6px 0;break-inside:avoid}
  dl div:last-child{font-weight:750}
  dd{margin:0;text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
  code{overflow-wrap:anywhere}
  .statement-note{margin-top:22px;font-size:13px}
  @media print{body{padding:0;background:white}.statement-body{box-shadow:none}h3{break-after:avoid}}
</style></head><body><main><h1>Proofline buyer statement</h1>${contents}</main></body></html>`
}
