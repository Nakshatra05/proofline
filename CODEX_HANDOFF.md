# Proofline continuation brief

Read this first, then README.md and SUBMISSION.md. Continue the existing project and preserve the verified Stripe flow.

## Goal and decisions

Nakshatra Goel is building at Make it Count, Stripe × The Product Folks in Gurugram on 12 December 2026. The goal is a polished, original product that judges can try immediately. The organizer’s final checklist requests a deployed URL, an explanation of Stripe usage and an optional video up to two minutes through the venue QR by 2 PM IST. Finalists demo live at 2:45 PM. An older public listing also mentioned a repo and one-page write-up. The user asked for a GitHub push. There is no authorization to publish a private repository, send messages to organizers or submit a form on the user's behalf.

Judging emphasizes Stripe depth, working demo, originality, real-world use and customers outside India. The user considered cross-border and then delegated the track choice. Lead with usage-based billing and show cross-border reconciliation as the differentiator. Keep the current idea distinct from the organizers’ examples about margin analysis, repricing and contract simulation.

An Indian AI support vendor sells verified resolutions to overseas buyers. Closing a ticket alone is weak evidence. Require a successful action and customer confirmation, exclude escalations and repeated case IDs, invoice once, then refund and correct usage if the issue returns. US, UK and German sample contracts use USD 1.25, GBP 1.00 and EUR 1.15. These are local price agreements, not exchange-rate quotes. The proposed business model is a monthly software fee paid by the vendor. The per-resolution price belongs to its buyer contract.

## Current product

- Public site https://proofline-billing.vercel.app and dashboard https://proofline-billing.vercel.app/app
- Repository https://github.com/Nakshatra05/proofline, main branch. Production was deployed independently to the existing Vercel project proofline-billing under nakshatras-projects-e6c89be7. A push alone may not deploy. Confirm the current deployment before making changes.
- The user approved the event sandbox secret in the Vercel Production environment only. Keep STRIPE_SECRET_KEY server-side. Never paste or commit its value. Vercel Production refers to the hosting target. Every payment remains a Stripe test payment.
- The user explicitly wants a 3D landing page and neobrutalism throughout. Preserve the custom rotating three-layer billing machine, lime, lavender, warm ivory, ink lines, hard shadows, bold DM Sans and Space Grotesk. Keep navigation to the working dashboard obvious on mobile and desktop. No slides or generic filler.
- public/scene.js projects 3D geometry onto Canvas. public/index.html and home.css are the marketing page. public/brand.css is shared. public/app.html, app.js, style.css, charts.js and icons.js implement the workspace. public/player.js and tour.js play an illustrated, silent 60-second replay without Stripe calls. The walkthrough is an animation, not a live screen recording.
- public/audit.js is shared by client and server. api/billing.js handles HTTP and billing.js handles Stripe REST, signed session binding, replay keys, audit digest and balance lookups. Server.js is lowercase server.js. Test suite lives in test/billing.test.js.
- Node 24, native ES modules, no frontend framework. Use npm install, npm run build, npm test, npm start. Port 3025. Without the key local mode is a labelled simulation. In the original shell outbound DNS was restricted. Vercel builds and Edge worked. The configured GitHub connection did not initially see the private repo, so check the actual remote before assuming git state is synchronized.

## Verified evidence

The production URL served the public product. In Edge, an actual Stripe sandbox run used a fictional Northstar Supply batch of 1,355 conversations. 169 escalations + 113 duplicates + 97 unconfirmed = 379 free cases. At $1.25, $473.75 stayed off the invoice. 976 verified units generated a $1,220 invoice and test Visa payment. Reopening #8454 generated a Stripe credit note and $1.25 refund. Both counts settled at 975, with $1,218.75 net billed. Stripe showed 92.4085 INR per USD, ₹112,738.37 gross, ₹8,380.97 fees, ₹104,357.40 pending net, ₹115.51 refund impact and ₹104,241.89 after refund. Actual test rates can change. No payout or live revenue was claimed. The original hash matched and a temporary edited reply failed the integrity check. Desktop and 390px layouts were inspected. GBP and EUR pricing passed local tests. Only the USD payment and refund were exercised against Stripe.

## Priorities for the next session

1. Keep the verified demo available through judging. Check the live landing page, demo playback and dashboard with a fresh tab before changing anything. Use the venue QR and current deadline as the submission source of truth. The user handles final submission. Do not trade the working flow for a rewrite.
2. Run npm test. Check the imports and local font build. If working from a fresh clone, inspect the default branch, compare with deployment and avoid overwriting newer work. Keep the repo private until the owner requests a visibility change.
3. If time allows, exercise a second buyer in the event sandbox, test a hosted-invoice decline and successful recovery, and review 360px layouts and keyboard access. Confirm that the newly posted usage summary converges and that a retry cannot double-refund.
4. For durable production use, authenticate organizations, persist invoices and case history across tabs and batches, sign source events and webhooks, add a transaction outbox for credit and meter retries, distributed rate limits, consent and data retention, human review and measured multilingual classification. The current model is heuristic and trained on a small synthetic set. The digest protects consistency only. A caller can prepare arbitrary synthetic inputs. The public endpoint is intentionally restricted to test keys.
5. Preserve truthful claims. The amounts here are reproducible sample calculations and one sandbox run. The JSON imports are user-supplied. There is no live Zendesk integration, subscription, production webhook pipeline or tested multilingual inference.

The goal is a concise live narrative. Show evidence → meter → payment → reversal → confirmed new meter total. Use the included submission copy as the starting point.
