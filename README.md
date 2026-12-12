# Proofline

**Usage-based billing for verified AI support resolutions.**

Proofline helps AI support vendors charge for outcomes and gives their customers a way to understand and challenge those charges. It checks each case against the evidence, records verified usage, issues a Stripe invoice in the buyer’s currency, and reconciles approved refunds with Stripe.

[Product site](https://proofline-billing.vercel.app/) · [Billing workspace](https://proofline-billing.vercel.app/app) · [Buyer review](https://proofline-billing.vercel.app/review?example=1)

## Who it serves

- **AI support providers** can price each verified resolution, review the cases that qualify, and invoice the buyer on the agreed terms.
- **Retailers and other buyers** can review the evidence for a billed case, report that the issue returned, and track the outcome of the request.
- **Finance teams** can reconcile metered usage, invoices, credit notes, processing fees, and the net impact on the seller’s Stripe balance.

## The product

### Verify the outcome

A shopper’s issue can generate several conversations, and a closed ticket can still end in a failed action or a human handoff. Proofline checks for a successful support action and a confirming customer reply. It excludes duplicate, escalated, and unconfirmed cases and keeps the decision beside the evidence in the audit ledger.

The Zendesk connector reads tickets and their audit histories through OAuth. In a connected workspace, a provider can trace the decision back to the source ticket and check for reopen events on an existing invoice. Teams can also import structured JSON records with stable case IDs.

### Turn verified usage into an invoice

Proofline checks imported cases against a durable billing record before issuing an invoice. A case reserved or billed in an earlier run is flagged, and the provider can keep the new cases from a mixed batch. The verified count is sent to Stripe Billing and applied to a Stripe invoice at the agreed unit price in USD, GBP, or EUR.

A fingerprint stored on the Stripe invoice binds the currency, price, evidence, and decisions used for that bill. The provider can compare it with the local record to detect changes after issuance.

### Resolve a disputed charge

The provider shares a signed link for a paid case. The buyer sees the verification checks and the amount for that case without access to the conversation transcript. A buyer report or a matching Zendesk reopen event enters the review queue. The provider decides whether to approve the refund.

On approval, Proofline creates a Stripe credit note, refunds the original charge, and removes one billable unit. Both views show the updated amount and reconciliation status. The case stays in the billing history after the refund.

### Reconcile the result

The vendor can export an invoice statement that summarizes the verified count, credits, and Stripe reconciliation. Proofline reads Stripe’s balance transactions for the recorded exchange rate, processing fees, and net proceeds where those values are available.

## Where Stripe fits

- **Billing Meters** receive aggregate usage at invoicing and a negative adjustment for each approved refund. Proofline compares the Stripe meter summary with its own count. [Stripe meter summaries](https://docs.stripe.com/api/billing/meter-event-summary/list)
- **Invoicing** creates one invoice line at the contracted unit price and exposes Stripe’s hosted payment page and PDF. [Stripe Invoicing](https://docs.stripe.com/invoicing/hosted-invoice-page)
- **Invoice metadata** binds the invoice to its original audit and records buyer and helpdesk review requests.
- **Credit Notes** document the change to the invoice and refund the original payment. Operation-specific idempotency keys let the original billing run retry safely. [Stripe credit notes](https://docs.stripe.com/invoicing/dashboard/credit-notes)
- **Balance Transactions** report the amount, fees, exchange rate, and net balance movement for payments and refunds. [Stripe balance transactions](https://docs.stripe.com/api/balance_transactions/object)

## Architecture

```mermaid
flowchart LR
    A["Zendesk audits or JSON records"] --> B["Verify evidence and review cases"]
    B --> C["Reserve case IDs in the billing ledger"]
    C --> D["Stripe meter and invoice"]
    D --> E["Buyer review and vendor approval"]
    E --> F["Stripe credit note and refund"]
    F --> G["Reconcile usage and invoice totals"]
```

- [public/audit.js](public/audit.js) contains input validation and the shared outcome rules. The server repeats the audit before billing.
- [billing.js](billing.js) handles sessions, Stripe operations, evidence fingerprints, and refund reconciliation.
- [zendesk.js](zendesk.js) and [zendesk-oauth.js](zendesk-oauth.js) map ticket audits to signed evidence and handle read-only authorization.
- [case-ledger.js](case-ledger.js) reserves imported case IDs before invoicing with conditional writes in private Vercel Blob storage. Connected imports are scoped to a Zendesk workspace and ticket. Manual imports are scoped to the browser workspace.
- [public/app.js](public/app.js) and [public/review.js](public/review.js) provide the vendor workspace and buyer review. [public/statement.js](public/statement.js) builds the downloadable statement.

## Developer setup

Use Node.js 22 or newer and npm.

```sh
npm ci
npm run build
npm test
npm start
```

The local workspace runs at [localhost:3025](http://127.0.0.1:3025). The frontend uses native ES modules and the test suite uses Node’s built-in test runner.

### Configure integrations

- Set **`STRIPE_SECRET_KEY`** on the server. The hosted workspace currently uses Stripe test keys for payment and refund operations.
- Set **`BLOB_READ_WRITE_TOKEN`** for a private Vercel Blob store to reserve case IDs across imported billing runs.
- To authorize a Zendesk workspace, configure **`ZENDESK_CLIENT_ID`**, **`ZENDESK_CLIENT_SECRET`**, and **`ZENDESK_REDIRECT_URI`** for an approved OAuth client. Register your deployment’s **`/api/zendesk-callback`**, enable the `read` scope, and use **Import usage → Import from Zendesk** to connect. Supply the ticket IDs and the checkbox field IDs that record action success and human handoff. [Zendesk OAuth](https://developer.zendesk.com/documentation/authentication/api-tokens-to-oauth/)

### Import format

For a JSON import, each record needs a unique conversation ID, a stable case ID shared by retries, a UTC timestamp, and explicit action and handoff flags. A batch can contain up to 2,000 records and 2 MB.

```json
[
  {
    "id": "8454",
    "caseId": "CS-8454",
    "name": "Account holder",
    "subject": "Account access",
    "time": "2026-12-12T05:00:00Z",
    "reply": "That fixed it thank you",
    "action": "Recovery link redeemed",
    "success": true,
    "handoff": false
  }
]
```
