# Proofline — Bill only for real fixes

Live product https://proofline-billing.vercel.app

Track: Usage-based billing

## Problem and customer

An AI support vendor in India sells resolutions to overseas retailers. The vendor can count closed chats, but its customer wants to know which problems actually stayed fixed. A handoff, a duplicate or a reopened ticket can all look like a successful resolution. Each disputed charge also creates work for finance when the buyer pays in dollars and the seller settles in rupees.

## Product

Proofline checks the customer’s reply against the backend action, rejects handoffs and duplicates, and produces a case-by-case billing record. The buyer can see why a case cost $1.25 or nothing. If a paid case reopens, one action reverses the charge and corrects usage. The AI support vendor is the paying customer for Proofline. A monthly software fee would let the vendor offer auditable outcome pricing without charging a percentage of disputed revenue.

## How we used Stripe

We send verified resolutions to a Stripe Billing meter and use the same verified count to finalize an invoice in USD, EUR or GBP. A SHA-256 fingerprint on the invoice ties it to the original evidence. The buyer can pay through Stripe’s hosted invoice or a sandbox Visa. When a case reopens, a Stripe credit note refunds one unit to the original card and a negative meter event reverses that unit. We compare Stripe’s meter summary with our ledger and read balance transactions to show FX, fees and the seller’s net balance impact.

## Live demo in 75 seconds

- 0–15s. “This AI vendor closed 1,355 conversations. Would you pay for all of them?” Show a duplicate and the unconfirmed reply on #8450. Open #8454 to show the successful action and confirmation.
- 15–30s. “We excluded 379 conversations. That kept $473.75 off the buyer’s invoice.” Click Review invoice and Create Stripe invoice.
- 30–45s. Pay with the sandbox Visa. “Stripe just collected $1,220 in test funds for 976 fixes. Here is what the Indian seller sees after FX and fees.”
- 45–60s. Reopen #8454 and confirm the credit. “The fix failed. We refunded the original $1.25 and reversed one unit of usage.”
- 60–75s. Show $1,218.75 net. Compare 975 units with Stripe once the summary posts. Show Verify audit against Stripe and Test a changed reply. “The next time a customer asks why they were charged, both teams can inspect the same evidence.”

Use synthetic inputs and Stripe sandbox only. The 60-second animation summarizes the test run. The interactive product performs the payment flow.
