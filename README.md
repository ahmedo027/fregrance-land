# Fragrance Land

Full local e-commerce system for Fragrance Land.

## Run the production-like local app

```bash
npm install
npm run local
```

Open `http://localhost:3012`.

The local server serves the built React app and exposes the API on the same port. Without Supabase variables, local development falls back to `${DATA_DIR}/store.json` and `${DATA_DIR}/uploads/`. In production, Supabase stores the catalog, categories, orders, pending checkouts, and uploaded product images so they survive Render restarts and deploys.

## Admin login

Default local credentials:

- Email: `admin@fragranceland.local`
- Password: `admin123`

Set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and `SESSION_SECRET` in `.env` before using the app beyond local testing.

## Stripe payments

Card payments use Stripe Checkout in AED. Set `STRIPE_SECRET_KEY` and `STRIPE_WEBHOOK_SECRET` in the environment. In Stripe Dashboard, create a webhook endpoint at `/api/stripe/webhook` and listen for `checkout.session.completed` and `checkout.session.async_payment_succeeded`. Card orders appear after Stripe confirms payment. International customers can also request a cash order. Open the order in the admin area and mark cash as received to deduct stock and include it in sales reports.

## Supabase persistence

The project uses a server-side Supabase state table and a public product-image bucket. The migration is in `supabase/migrations/20261119000000_fragrance_land_state.sql`.

Set these variables on the server. `SUPABASE_SECRET_KEY` is a server-only secret; never put it in React/Vite variables or commit it to GitHub. If your project still shows the older key format, `SUPABASE_SERVICE_ROLE_KEY` is also accepted by the Node server.

```text
SUPABASE_URL=https://your-project-ref.supabase.co
SUPABASE_SECRET_KEY=your-server-only-supabase-secret-key
SUPABASE_STORAGE_BUCKET=fragrance-products
```

## Financial accountant

The private `/admin/accountant` page is available after the admin signs in through `/admin`. `/accountant-test` remains a compatibility alias. The financial workspace includes date-filtered revenue, gross profit, net profit, expenses, cost of goods sold, break-even progress, raw-material inventory, production batches, finished-product inventory, outside sales, low-stock alerts, audit logs, and the OpenAI assistant. Website orders remain collected automatically from successful Stripe payments.

Accounting records use dedicated Supabase tables: expenses, materials, outside sales, production batches, batch-material lines, idempotent inventory movements, and audit logs. Existing products, orders, customer records, and the original `fragrance_land_state` store are preserved.

Material costs are normalized to usable base units: liters become ml and kilograms become grams. For example, AED 1800
for 1 liter becomes AED 1.80 per ml, while AED 1200 for 2 kg becomes AED 0.60 per gram. A production batch multiplies
each recipe quantity by its material's base-unit cost, so 250 ml plus 100 g costs AED 510 before packaging. Materials
categorized as packaging materials, bottles, or boxes are tracked separately as packaging cost.

The selling price calculator uses product and packaging costs, the target profit margin, delivery charges, and the payment method. The report separates product sales from shipping collected. Website card orders use the actual AED processing fee when Stripe returns it. Other card fees are estimated using [Stripe UAE standard pricing](https://stripe.com/ae/pricing). Cash orders incur zero Stripe fees.

To enable the OpenAI analysis assistant, add these server-only variables in Render. Never expose `OPENAI_API_KEY` to the browser, Vite variables, or GitHub.

```text
OPENAI_API_KEY=your-openai-api-key
OPENAI_MODEL=gpt-5-mini
ACCOUNTANT_ENABLED=true
```

The arithmetic remains server-calculated; OpenAI receives the financial summary without customer names, emails, phone numbers, or addresses and provides explanations and business observations.

Set `ACCOUNTANT_ENABLED=false` in Render when you want to hide the Accountant link and redirect `/admin/accountant` back to the shop. Set it to `true` or remove it to show the page again.

AI record requests are confirmation-gated: the assistant prepares a draft, the admin reviews it, and only the explicit confirmation button executes a validated backend action.

## Cloudflare Workers

The standalone Worker serves the Vite build and runs the shop API. The shop's Durable Object coordinates updates to the shared Supabase state. Supabase holds the catalog and orders, and Stripe handles payments.

Create `saifs-shop-preview` and `fregrance-land` in Cloudflare. In Cloudflare **Settings → Variables and Secrets**, set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `SESSION_SECRET`, `SUPABASE_SECRET_KEY`, `STRIPE_SECRET_KEY`, and `STRIPE_WEBHOOK_SECRET` as secrets. The admin password must have at least 12 characters and the session secret at least 32. Set `OPENAI_API_KEY` if the accountant's AI features are enabled. Use the Stripe signing secret for the intended webhook endpoint.

Set `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` in your local environment, then build and deploy the read-only preview.

```bash
npm ci
npm run build
node cloudflare/deploy.mjs saifs-shop-preview
```

Once the checkout flow and webhook are verified in a test environment, schedule the production cutover so Render and the Worker never accept writes independently at the same time. In Cloudflare, use the existing Supabase project and the live Stripe webhook signing secret. Keep the same public webhook endpoint at `https://www.saifs.shop/api/stripe/webhook`.

```bash
node cloudflare/deploy.mjs fregrance-land --activate-production
```

Attach `www.saifs.shop` to the Worker after the Cloudflare DNS zone becomes active. Confirm the shop loads on the custom domain, then check the admin orders and the Stripe webhook delivery before retiring Render.
