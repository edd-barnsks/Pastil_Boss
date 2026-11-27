# Oten V3 — Orange & cream storefront and management workspace

## Updating your existing project
1. Export a backup of your existing MySQL database in phpMyAdmin. Keep the original V2 folder and your private `backend/.env` (including APP_KEY). Extract V3 to a separate folder, copy your existing `.env` into the new backend and retain any existing files in `backend/storage/app/public`. Do not generate a new APP_KEY for an existing database.
2. In VS Code, open the extracted `Oten-main` folder. Backend terminal:
   ```sh
   cd backend
   composer install
   php artisan config:clear
   php artisan migrate
   php artisan storage:link
   php artisan serve
   ```
   If `storage:link` says it already exists, verify the link points to this project's `storage/app/public`. Windows may require Developer Mode or elevated permissions for symlinks. Do not run migrate:fresh, db:wipe or seed an existing database.
3. In a second terminal:
   ```sh
   cd frontend
   npm ci
   npm run dev
   ```
   Visit http://localhost:5173. Use a Node version compatible with the existing Vite 8 dependencies (Node 22.12+ or 20.19+).

## What changed
- Orange/cream branding, temporary bowl mark, favicon, updated hero, larger product photos, mobile navigation, fallback product image, simplified customer copy. Existing product image URLs are retained. No new promotions; existing ₱50 discount for orders ≥ ₱500 remains in checkout; the former promotional homepage strip was removed.
- Menu search, category filter, price/popularity/availability sorting, stock-only and favorites filters. Favorites are saved per customer (or guest) in the current browser; not synced across devices.
- My Orders, live status polling every 5 seconds while tracker is open, reopening after closing, cancelled status, reorder using current products and stock, printable order receipts. Guest orders created in V3 have a server-issued tracking token stored in the browser; old guest orders are not retroactively linked, and clearing browser storage or rotating APP_KEY loses access to guest tracking. Signed-in account order history continues to use Sanctum.
- Two-step checkout with delivery and payment/review; existing COD, GCash and card behavior unchanged (no gateway).
- Admin/cashier sidebar, paid revenue and stock KPIs, recent orders, status/channel filtering, customer search and purchase history, inventory filters, product image uploads with client-side resizing and preview, store settings for name/logo/contact/hours, sales date filters and daily order value bars. Existing database laboratory retained. Inactive unused Laravel React copy removed; frontend/ is canonical.
- Walk-in cash POS uses the existing transactional order/stock logic. Requires authenticated employee; records paid/delivered and channel walk_in. No online payment integration added. Receipts are order summaries, not official tax invoices. Daily paid sales figures only include orders marked paid; existing online orders remain pending under the old payment behavior.
- One new additive migration: orders.channel (old rows default online) and store_settings. No existing records deleted. Uploads are stored on Laravel's public disk; removing an image clears its product/settings reference but does not delete underlying files (to avoid broken shared references). For production, serve /storage from Laravel and configure the existing API base URL appropriately.

## Before using real data
Source validation: JavaScript/JSX parsed using TypeScript parser; PHP files checked using `php -l`. Full Vite build, Laravel migrations, live database transactions and browser tests are not verified here because the project dependencies could not be installed in the environment and no live MySQL database was available.

Manual test checklist:
- Log in as each role; confirm the customer cannot access staff APIs/settings. Confirm cashier sees POS but not admin-only pages.
- Browse menu on desktop and narrow mobile width; search/sort/favorite products; break an image URL and check fallback.
- Upload a photo, save, refresh, replace/remove it; update logo and check navigation/footer/auth/favicon.
- Place a guest and a signed-in order. Close and reopen tracker; update status as staff; confirm within 5 seconds and check cancelled display. Refresh and reopen My Orders. Test a second customer cannot access another customer's order, and invalid guest token is rejected.
- Reorder an existing order; verify stock cap and current price. Print receipt or save as PDF from browser print dialog.
- Checkout walk-in order with insufficient cash (reject), then valid cash; confirm one stock deduction, order channel, paid status and receipt.
- Cancel an online order and confirm stock restored once. Test date filters and compare report totals to database records.
- Verify `npm run build` locally. Verify existing academic lab pages and database triggers.
