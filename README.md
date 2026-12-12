# Proofline

**Bill only for real fixes.** Proofline lets AI support vendors audit an international buyer’s bill, collect a local-currency payment, and reverse a charge if the fix fails.

[Live product](https://proofline-billing.vercel.app) · [Open dashboard](https://proofline-billing.vercel.app/app) · [Project handoff](CODEX_HANDOFF.md) · [Demo script and submission](SUBMISSION.md)

## Try a complete sandbox run

1. On the landing page, compare USD, GBP and EUR under **From ticket to settlement**. **Open sample case** opens #8454 with that contract in a fresh tab. Opening the dashboard directly defaults to the US contract at $1.25 per verified case.
2. Inspect #8454, #8451 and #8450. Review the evidence, duplicate reference and ambiguous text. You can edit a reply before billing. Use an unchanged sample for the numbers below.
3. Select **Review invoice → Create Stripe invoice**. The app reports usage, creates an invoice item for the verified quantity, finalizes the invoice and exposes the hosted invoice and PDF.
4. Choose **Pay $1,220.00 with test Visa**. The server attaches a sandbox payment method. Alternatively, pay the hosted invoice using a Stripe test card. Never enter real payment details.
5. Reopen #8454 and confirm the $1.25 refund. Inspect the credit note and the INR balance impact. The meter updates asynchronously. Refresh if necessary.
6. Compare the 975 remaining units with Stripe and use **Verify audit against Stripe → Test a changed reply**. The browser alters a temporary copy and recomputes its hash.

## Run locally

Use Node 24 and npm. From the repository root run

```sh
npm ci
npm run build
npm test
npm start
```

Open http://127.0.0.1:3025. Without credentials, the app labels local simulations. Set STRIPE_SECRET_KEY in the server environment before starting for real sandbox calls. The server rejects live keys. No browser key is required. Use only synthetic data.

The build copies licensed DM Sans and Space Grotesk fonts from Fontsource. The server, UI and tests have no other npm dependencies. Tests can run with Node alone. Vercel serves the public directory and the Node API in api/billing.js.

## Evidence and money

| Step | What happens |
| --- | --- |
| Audit | An English naïve Bayes classifier scores the final reply. Negation and uncertain language, failed actions and human handoffs can block charges. Each case ID qualifies at most once per batch. |
| Meter | Stripe Billing receives a positive aggregate for the sandbox customer. Invoice quantity comes from the same audited batch. Meter summaries are asynchronous and independently compared later. |
| Invoice | A manually finalized, one-off Stripe invoice holds the audit digest. Funds are collected by the invoice payment flow. No subscription or duplicate meter-driven invoice is created. |
| Reopen | A one-unit credit note refunds the original payment. A separate negative event corrects the meter. Stripe balance transactions supply conversion, fees and refund impact. |
| Integrity | SHA-256 detects changed inputs or decisions after issuance. Authenticating the original support data is a separate problem. |

## Input

Import a JSON array up to 2 MB and 2,000 rows. The UI supplies a sample template. Each conversation needs a unique id, a stable caseId, a UTC timestamp, and explicit success and handoff booleans.

```json
[{"id":"8454","caseId":"CS-8454","name":"Sample Buyer","subject":"Account access","time":"2026-12-12T05:00:00Z","reply":"That fixed it thank you","action":"Recovery link redeemed","success":true,"handoff":false}]
```

The browser keeps the active batch in sessionStorage. The server receives the batch to re-evaluate it. The Stripe invoice holds a digest and aggregate counts. Use the CSV and JSON exports before resetting the batch.

## Boundaries

This is a working Stripe sandbox product. It has no live-money mode, tenant accounts or durable helpdesk integration. The sample text model is small and English-only. The service uses signed 12-hour sessions, per-operation idempotency keys and process-local rate limits. Before serving paying users, add authenticated organizations, durable per-case uniqueness, signed source events, retryable reconciliation jobs, webhook verification, model evaluation and privacy review. Test dispute and export workflows per market.
