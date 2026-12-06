MARTATOR LAUNCHER X3 — Supabase + Cloudflare Pages migration

WHAT IS INCLUDED
- Original MARTATOR visual identity, homepage, legal pages, FAQ and original plan prices.
- Supabase email/password auth, OAuth buttons (Google/Microsoft require provider setup).
- Profile drawer, avatar upload to Supabase Storage, display name.
- Personal cabinet: purchases, keys, activation, subscription, devices, payments, payment methods.
- Cloudflare Pages Functions for session validation, license activation, account data and owner-only license administration.
- Supabase SQL schema with RLS and avatar bucket policies.

ORIGINAL PLANS (preserved from source project)
START — 110 RUB / 1 month / 1 PC
PRO — 300 RUB / 3 months / up to 2 PCs
ULTRA — 600 RUB / 6 months / up to 3 PCs
LIFETIME — 2,689 RUB / lifetime / unlimited PCs
Minecraft launches are unlimited on all plans.

IMPORTANT LIMITATIONS
1. Payments are NOT live yet. The UI lists bank card, SBP and cryptocurrency as planned options. Platega credentials, merchant settings and webhook documentation are needed before payment collection or automatic order/key issuance can be enabled. Do not accept payments until webhook verification is implemented.
2. Device rows and display are prepared, but actual computer binding requires the MARTATOR desktop launcher to send a secure device attestation. Do not treat browser fingerprinting as secure device binding.
3. Google and Microsoft OAuth require enabling the providers and redirect URLs in Supabase Auth settings. Email signup may require email confirmation depending on Supabase settings.
4. The owner-only admin panel requires OWNER_USER_ID to be set to the UUID of the owner's new Supabase Auth account. The old Clerk user ID cannot be reused as a Supabase UUID. The server checks OWNER_USER_ID; hiding the link in the browser is not the security boundary.
5. The Supabase service-role key must only be configured as a Cloudflare Pages secret. Never put it in config.js, HTML, or client JavaScript. The owner admin and license API use this secret only inside Pages Functions.
6. Existing user passwords/sessions cannot be migrated from Clerk to Supabase. Users will need to register or sign in again. License data migration requires a controlled export/import and key mapping; this starter migration does not copy production data automatically.

DEPLOYMENT
A. Supabase
1. Create a Supabase project.
2. For the license/admin module, open SQL Editor and run the root-level file supabase-admin-licenses.sql once. It creates the private martator_licenses table.
3. In Project Settings / API, copy Project URL and anon/publishable key into config.js. NEVER use service_role in config.js.
4. Enable Email auth. For Google/Microsoft, configure OAuth providers and callback URLs in Supabase Auth.
5. Register your owner account. In Authentication / Users copy its UUID.

B. Cloudflare Pages
1. Create a Pages project and connect this folder/repository, or upload the project using a supported Pages deployment workflow. Build command: leave empty. Build output directory: /.
2. Add these environment variables/secrets to Pages (Production and Preview if used): SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY (encrypted secret), OWNER_USER_ID. Set OWNER_USER_ID to the exact UUID of the owner's Supabase Auth account; keep it in Cloudflare settings, not public source files.
3. Set SUPABASE_SERVICE_ROLE_KEY as an encrypted secret, never a public variable.
4. Run supabase-admin-licenses.sql in Supabase SQL Editor. Do not grant anon/authenticated access to martator_licenses; only the service role should access it.
5. Deploy. Pages Functions under /functions/api become /api routes. Test /api/admin/check while signed in as the owner; it should return isOwner=true.

C. Owner admin
- OWNER_USER_ID must be the UUID of the owner's Supabase Auth account.
- Admin access is enforced by the server on every /api/admin request.
- A different signed-in user receives 403 even if they manually open admin.html.

D. Payments and desktop launcher
- Configure Platega credentials and implement its documented signature verification/webhook before enabling checkout.
- Connect the desktop launcher's device registration to a server endpoint with an app-issued device credential before enforcing device limits.

PROJECT FILES
- index.html / styles.css / app.js: public website and profile drawer
- account.html: auth, profile, avatar, cabinet sections
- admin.html / admin.js: owner-only license management UI
- functions/: Cloudflare Pages Functions
- supabase/schema.sql: database schema and RLS
- config.js: public browser configuration placeholders
