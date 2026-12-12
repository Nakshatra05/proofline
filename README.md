# Proofline

**Bill only for real fixes.** Proofline helps AI support vendors charge for verified resolutions. It checks each case against the evidence, issues a Stripe invoice in the buyer’s currency, and refunds the unit price if a paid case reopens.

[Product walkthrough](https://proofline-billing.vercel.app/) · [Try the Stripe sandbox](https://proofline-billing.vercel.app/app)

## Why Proofline exists

An AI support vendor agrees to charge a retailer per resolved case. The helpdesk records how many conversations closed. A closed conversation can include a failed action, a handoff to a human, or a duplicate case. The buyer wants to know which fixes actually worked. The vendor needs a rule it can apply consistently and a way to correct charges when a fix fails later.

Proofline checks whether the backend action succeeded and the final customer reply confirmed the fix. It excludes human handoffs and charges each qualifying case at most once per batch. The conversation ledger records how each decision was made. The review screen gives finance a chance to inspect the numbers before creating the invoice.

## A worked example

The fictional retailer Northstar Supply pays **$1.25 per verified resolution**. Proofline reviews 1,355 conversations and excludes 169 human handoffs, 113 duplicate cases, and 97 unconfirmed fixes. Those 379 conversations would have added $473.75 to a bill based solely on conversation count.

- **976 verified resolutions** generate a **$1,220.00 USD** Stripe sandbox invoice.
- Case **#8454** is a two-factor authentication issue. The recovery link was redeemed and the customer confirmed they could log in again.
- Reopening that paid case issues a **$1.25 credit and refund** and reduces the metered quantity by one.
- The buyer’s net billed amount becomes **$1,218.75**. Proofline and the Stripe meter reconcile to **975 resolutions** once the meter summary catches up.

The sample also includes a UK buyer at £1.00 per verified resolution and a German buyer at €1.15. These are contract prices. If Stripe converts a payment, Proofline reads the actual conversion rate and fees from the seller’s Stripe balance transaction.

## Run the demo in the browser

1. Open the landing page. Compare USD, GBP, and EUR in the interactive invoice and toggle **Simulate a reopened case**. The preview changes both the credit amount and the remaining billable resolutions.
2. Choose **Open sample case** to inspect #8454 under the selected contract. In the ledger, #8451 shows a duplicate and #8450 shows an uncertain reply.
3. Choose **Review invoice**, then **Create Stripe invoice**. Confirm that the app shows a Stripe sandbox invoice, its payment action, and the hosted invoice link.
4. Pay with the in-app test Visa or use a Stripe test card on the hosted invoice. Review the seller balance section for conversion, fees, and the net proceeds recorded by Stripe.
5. In **Buyer review**, choose **Share case #8454 with buyer**, then **Open buyer view**. In that tab, select **Report a reopened case**. The buyer sees the verification checks for the one case and the invoice impact.
6. Back on the invoice, close the share dialog and open **Review case #8454** when it appears. Choose **Approve refund** and confirm the credit. Refresh the buyer tab to see the result, and check that **Usage reconciliation** reaches 975 units in both views.
7. Choose **Verify audit against Stripe**, then **Test a changed reply**. The dashboard compares the original fingerprint to a temporary edited copy.
8. Open **Buyer statement** on the invoice to review and download a print-ready summary of the usage, exclusions, credits, and reconciliation. The export includes aggregate figures and omits the conversation contents.

Every transaction in the demo uses Stripe test funds and fictional buyers.

## How Proofline uses Stripe

- **Billing Meters** record the verified usage for each sandbox customer. Proofline sends a positive aggregate event at issuance and a separate negative event after a paid case reopens. It reads Stripe’s asynchronous meter summaries to compare posted usage with the local count. [Stripe meter summaries](https://docs.stripe.com/api/billing/meter-event-summary/list)
- **Invoicing and payments** use the same audited count to create a one-time invoice line at the contract rate. Proofline finalizes the invoice and exposes Stripe’s hosted invoice link and PDF. The dashboard can also attach a sandbox Visa for the demo. [Stripe hosted invoice page](https://docs.stripe.com/invoicing/hosted-invoice-page)
- **Invoice metadata** stores the audit’s SHA-256 fingerprint. It covers the evidence, decisions, contract currency, and unit price. Comparing fingerprints detects changes after issuance. The verification applies to the data used for the bill.
- **Buyer review** uses a signed link for one paid case. Stripe invoice metadata holds the request so both browser tabs can read it. The buyer can request a review. Only the signed vendor billing session can issue the credit. Links expire with that billing session, and the buyer view omits conversation contents.
- **Credit notes and refunds** reverse one unit on a paid invoice and return the original amount to the buyer. Proofline uses idempotency keys so retrying the same operation within a sandbox session reuses the existing Stripe write. [Stripe credit notes](https://docs.stripe.com/invoicing/dashboard/credit-notes)
- **Balance transactions** show the buyer payment’s conversion, Stripe fees, and refund impact in the seller’s balance currency when the entries are available. [Stripe balance transactions](https://docs.stripe.com/api/balance_transactions/object)

## Architecture

```mermaid
flowchart LR
    A["Sample data or JSON"] --> B["Proofline audit and invoice review"]
    B --> C["Stripe Billing meter"]
    B --> D["Stripe invoice and payment"]
    D --> E["Credit note and refund on reopen"]
    E --> C
    C --> F["Usage reconciliation"]
    D --> G["Seller balance readback"]
    E --> G
```

- [public/audit.js](public/audit.js) contains shared input validation, contract rates, sample records, and the outcome rules. The browser runs them for review. The server re-evaluates the batch before sending transactions to Stripe.
- [api/billing.js](api/billing.js) handles HTTP requests. [billing.js](billing.js) signs short-lived sessions, binds invoices to the original audit, and calls Stripe using per-operation idempotency keys.
- [public/app.js](public/app.js) powers the ledger, invoice screen, and reconciliation. [public/statement.js](public/statement.js) generates the buyer statement preview and HTML export.
- [public/index.html](public/index.html) presents the product walkthrough and interactive sample invoice. [public/scene.js](public/scene.js) renders the 3D billing machine in Canvas.

## Run locally

Use Node.js 22 or newer and npm. From the repository root run

```sh
npm ci
npm run build
npm test
npm start
```

Open [http://127.0.0.1:3025](http://127.0.0.1:3025). The font build copies licensed DM Sans and Space Grotesk assets from Fontsource. The app uses native ES modules and Node’s built-in test runner.

The local server defaults to a labelled simulation. To exercise Stripe, supply a sandbox secret key through the server’s `STRIPE_SECRET_KEY` environment variable before starting it. The server accepts Stripe test keys and keeps the key out of the browser.

### Import a batch

The app accepts a JSON array of up to 2,000 synthetic records and 2 MB. Use a unique `id` for each conversation, a stable `caseId` across retries, a UTC timestamp, and explicit action and handoff flags. You can download a template from **Import usage**.

```json
[
  {
    "id": "8454",
    "caseId": "CS-8454",
    "name": "Sample Buyer",
    "subject": "Account access",
    "time": "2026-12-12T05:00:00Z",
    "reply": "That fixed it thank you",
    "action": "Recovery link redeemed",
    "success": true,
    "handoff": false
  }
]
```

## Sandbox scope

Proofline’s demo uses an illustrative English reply classifier and browser-tab storage. It supports the bundled sample and synthetic JSON imports. The audit compares the data used for a particular invoice with its recorded fingerprint. Real support deployments would require authenticated organizations, durable case history, trusted source events, and validation on representative support conversations.
