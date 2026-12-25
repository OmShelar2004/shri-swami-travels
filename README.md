Shri Swami Travels
A modern, mobile-friendly travel and tour booking platform for Shri
Swami Travels, a Maharashtra-based travel business. The planned
platform will help customers explore tour packages, enquire about
vehicle rentals, request bookings and, once the payment workflow is
implemented and verified, pay online.
Project status: Public website foundation implemented. The site supports
destination/package discovery, fleet browsing, WhatsApp/call contact, and a
server-validated enquiry flow that persists to Supabase after production
credentials and the included database migration are configured. Online payment,
customer accounts, and a staff admin dashboard remain future phases.

Table of Contents
- Project Overview
- Current Implementation
- Business and Services
- Planned Website Features
- Planned Technology Stack
- Architecture Principles
- Booking and Payment Workflow
- Security Requirements
- Getting Started
- Environment Configuration
- Testing and Quality
- Development Workflow
- Business Information to Confirm
- Project Roadmap
- Contact
Project Overview
Shri Swami Travels provides domestic tour packages, pilgrimage trips,
sightseeing and passenger transportation services. This project aims to
create a professional online presence where visitors can:
- Discover destinations and tour packages.
- Review itineraries, inclusions, exclusions and trip details.
- Explore available vehicle categories and request a rental quotation.
- Select a departure and submit a booking.
- Complete an online payment when the production payment integration
  is enabled.
- Access booking and payment information through an authenticated
  customer account, if customer accounts are enabled.
The business owner will have a protected administration area to manage
packages, departure schedules, vehicle information, bookings and payment
records.

The website should be designed for mobile-first use, clear navigation,
accessibility, search-engine discoverability and maintainability by
future developers.

Current Implementation
- Responsive pages for packages, destinations, fleet, booking, contact, FAQ,
  and legal-policy placeholders.
- A cinematic home-page hero with a GSAP entrance timeline and reduced-motion
  support.
- A server-side enquiry API at `POST /api/enquiries` that validates input,
  applies origin and request-size checks, uses a honeypot, and saves valid
  enquiries to Supabase's `customer_enquiries` table.
- Route metadata, canonical URLs, `robots.txt`, and `sitemap.xml` for search
  engines and social sharing.
- Security headers, nonce-based Content Security Policy, production HSTS, and
  browser permission restrictions.
- GitHub Actions checks for production dependency audits, tests, linting,
  production builds, and secret scanning. Dependabot checks dependencies weekly.
- A forward-only Supabase booking foundation and inventory-engine migrations are
  committed. They are applied to the Supabase test project only, not to a live
  production database.
- A core booking backend (Milestone 3): `POST /api/bookings`, `GET /api/bookings`
  and `GET /api/bookings/{reference}` for signed-in customers, server-side INR
  pricing (full or 30% advance), 10-minute seat holds and booking status history.
  It has no payment collection yet.
- Admin-configurable, versioned payment, cancellation and refund policies
  (`/admin/policies`), with booking snapshots, cancellation review and refund
  records (`/admin/cancellations`). See `docs/policy-management.md`.

Before launch, configure Supabase and production secrets, publish approved
legal/business information, connect the real domain, and complete final QA.

## Delivery History and Current Context

This project began as a static, mobile-friendly travel website for Shri Swami
Travels. It has since been extended without replacing the original public pages
or enquiry experience.

### Completed website work

- Created/maintained public pages for home, destinations, packages, individual
  package details, vehicle fleet, booking enquiry, contact, about, FAQ, and
  legal-policy placeholders.
- Added supplied destination and tour artwork to the repository for future
  approved catalogue use.
- Rebuilt the homepage hero as a cinematic travel experience with GSAP entrance
  animation, optimized poster imagery, optional desktop parallax, CTA links,
  and reduced-motion support.
- Added English, Hindi, and Marathi language support already present in the
  application structure.

### Completed platform foundations

- Upgraded Next.js to `16.4.6` and added GSAP.
- Added a server-side enquiry endpoint. It validates user input, uses a
  honeypot, checks origin/content type/request size, applies a best-effort
  in-memory rate limit, and persists enquiries through the server-only
  Supabase service-role client.
- Added SEO metadata, canonical URLs, social preview metadata, `robots.txt`,
  and a package-aware `sitemap.xml`.
- Added security headers, a nonce-based Content Security Policy, production
  HSTS, clickjacking protection, restrictive browser permissions, and
  cross-origin protections.
- Added GitHub Actions for dependency auditing, tests, lint, production build,
  and secret scanning; Dependabot checks dependencies weekly.

### Completed booking-backend foundations

- Documented the approved booking architecture in
  `docs/booking-architecture.md`.
- Added a forward-only booking-foundation migration with normalized itinerary,
  pricing, inventory, booking-hold/history, payment transaction/webhook,
  cancellation, quotation, follow-up, and admin-role structures.
- All money fields introduced by the booking foundation use `BIGINT` paise and
  INR only.
- Added immutable booking snapshot columns so package/departure/pricing/payment
  rule changes cannot alter existing booking obligations.
- Added trusted database functions for atomic seat holds, idempotent hold
  release/expiry, seat confirmation, and late-payment reallocation. These
  functions are revoked from public/browser roles and granted only to
  Supabase's `service_role`.

### Completed core booking system (Milestone 3)

- Server-side booking creation for signed-in Supabase Auth customers: validation,
  published/open/cutoff checks, atomic seat hold through the Milestone 2 engine,
  `SST-XXXXXXXX` booking references, travellers, and status history.
- Integer-paise pricing from `package_pricing_rules`: full payment, or 30% advance
  with 70% balance due 7 days before departure (advance refused inside 7 days).
  Rounding: advance rounded up to the paisa, balance is the remainder.
- Immutable package, departure, pricing and payment-rule snapshots on each booking.
- Idempotent retries, expired-hold handling (`EXPIRED` status), separate booking
  and payment status, and customer-only access through RLS plus explicit ownership checks.
- Fixes to the Milestone 2 SQL (missing-inventory guard, late-payment check,
  timezone-safe hold expiry). See `docs/booking-architecture.md`.
- Booking limits: at most 3 unpaid bookings and 10 new bookings per hour per
  customer (database-enforced), plus a per-IP limit on the booking endpoint.
- Unit/route tests (Vitest) and a SQL integration test suite that passed on a
  disposable PostgreSQL 16 database and, on 2026-12-03, on the Supabase test
  project `shri-swami-travels-test` (see `docs/testing.md`).

### Completed customer sign-in and booking pages

- Email one-time-link sign-in (Supabase Auth), sign-out, and a "My bookings" page.
- `/book`: choose a package and departure, see seats left and the price, add
  travellers, pick full or 30% advance payment, and book.
- Hidden behind `NEXT_PUBLIC_ONLINE_BOOKING_ENABLED` (off by default) until online
  payment exists. The enquiry form is unchanged. Setup steps: `docs/customer-accounts.md`.

### Completed policy management

- Admin area `/admin` for active `admin_users` (roles `STAFF` and `OWNER`): drafts,
  owner-only publishing with an approval note, immutable published versions, version
  history and audit logs; global, package and departure-specific versions.
- Checkout shows the terms in force and requires an "I accept" tick; the booking stores a
  copy of the accepted version. Payment rules (advance %, due dates, hold time) come from
  the published policy.
- Customers can view the terms they accepted and request a cancellation; owners approve or
  reject with the refund calculated from the booking's own terms; staff record refunds.
  Company cancellations always offer a full refund.
- Public `/payment-policy`, `/cancellation-policy` and `/terms` pages are generated from the
  published version.
- **Not published yet.** The proposed cancellation percentages are only in a draft and need
  owner/legal approval; the refund processing estimate and the OWNER account are still to be
  decided. Until a version is published, online booking is refused and the policy pages show
  "being finalised" wording. Details and an owner checklist: `docs/policy-management.md`.

### Completed admin dashboard (read-only)

- `/admin` overview: bookings today and this week, unpaid holds, confirmed and
  balance-due bookings, open cancellations, new enquiries, latest bookings and
  next departures.
- `/admin/bookings`: search by reference, name, phone or email; filter by status
  and departure; each booking shows customer, trip, money, payments, travellers,
  status history, accepted terms and cancellations.
- `/admin/departures` (seats confirmed, held and free) and `/admin/enquiries`
  (tour and vehicle enquiries).
- Read-only: it changes nothing. Tours, dates and prices are still edited in
  Supabase. Migration `20261203030000_admin_dashboard_access.sql` lets admins
  read seat counts.

### Fixed: JavaScript blocked in production builds

The strict security policy (CSP) blocked all of the site's JavaScript in production builds,
including the enquiry form, language switch and hero animation, because pages were pre-built
without the per-request nonce. Pages now render per request. See "Content Security Policy"
in `docs/architecture.md`.

### Important current limits

- Only a Supabase **test** project (`shri-swami-travels-test`) has been migrated. No
  production Supabase project exists yet, and the website is not yet connected to one.
- The admin UI shows bookings, departures and enquiries and manages policies,
  cancellations and refunds. It adds group departure dates and closes or reopens
  them for booking, but cannot yet edit an existing date. There is no Razorpay integration, webhook, or payment collection yet, so
  online booking stays switched off in production and refunds cannot be recorded until
  payments exist.
- The two policy-management migrations and the admin-dashboard migration are not yet
  applied to the Supabase test project.
- Email sign-in needs Supabase redirect URLs and, before launch, custom SMTP
  (see `docs/customer-accounts.md`). The new pages are English-only.
- The booking/inventory SQL passes its integration tests on plain PostgreSQL 16 and on
  the Supabase test project. The website pages and email sign-in have not yet been tried
  end to end against that project.
- Group dates added at `/admin/departures` get their seat count and price automatically. This
  needs `20261225120000_admin_group_departures.sql`; until it is applied, adding a date shows
  a setup message. A departure entered directly in Supabase still needs an active
  `package_pricing_rules` row before it can be booked.
- Table `created_at`/`updated_at` defaults use `timezone('utc', now())`, so the
  database timezone must stay UTC (the Supabase default).
- Existing package descriptions, promotional prices, dates, legal pages, and
  contact details still require stakeholder approval before public launch.
Business and Services
Tour packages and destinations
The following destinations and package categories have been supplied by
the business:
1. Daily Tour Package
2. Mahabaleshwar
3. Goa
4. Shimla--Kullu--Manali
5. Exotic Kashmir
6. Kerala
7. Ashtavinayak Darshan
8. Mumbai Darshan
9. Tirupati Balaji Darshan
Promotional material for some packages mentions the following details.
These are reference information only and must be confirmed with the
business before being published as current offers:
- Mahabaleshwar: A promotional package describes a two-night stay
  with breakfast, lunch and dinner, sightseeing by tourist taxi,
  Mahabaleshwar Darshan and Panchgani Darshan. Places shown include
  Arthur's Seat, Lingmala Waterfall, Venna Lake, Strawberry Farm and
  Panchgani viewpoints.
- Exotic Kashmir: A promotional poster describes a five-night
  package featuring Srinagar, Gulmarg, Pahalgam, Dal Lake and Shalimar
  Bagh. It mentions sightseeing, accommodation, pickup/drop and
  breakfast/dinner.
- Konkan / Malvan: Promotional material describes a three-night
  stay with food, bus travel and sightseeing around Malvan, Tarkarli
  and nearby attractions. Confirm whether this is an active package
  before listing it.
Package prices, dates, hotel names, itineraries, transport arrangements,
inclusions, exclusions, availability and cancellation terms must be
maintained from business-approved information. Do not invent or assume
these details.
Vehicle rental and transport
Vehicle categories supplied by the business:
- Toyota Innova Crysta
- 17-seater Traveller
- 20-seater Traveller
- 26-seater Traveller
- 35-seater bus
- 45-seater bus
- 49-seater bus
Vehicle specifications, amenities, photographs, rental rates and
availability must be confirmed by the business. The site should support
quotation requests with travel date, pickup point, destination and
passenger count.
Business contact numbers
- 9323923183
- 9324923183
- 9076024545
Use these numbers consistently in the contact area and relevant enquiry
flows. Confirm which number should receive booking notifications and
WhatsApp enquiries before launch.

Business name: Shri Swami Travels
Operating location / registered address: To be confirmed.
Planned Website Features
Public website
- Home page with company introduction and featured destinations.
- Tour package listing and individual package detail pages.
- Package itinerary, photo gallery, inclusions and exclusions.
- Departure date and availability display.
- Vehicle fleet and rental enquiry pages.
- Contact and about pages.
- FAQ, privacy policy, terms and conditions, and cancellation/refund
  policy.
- Responsive layout for mobile, tablet and desktop.
- Search-engine metadata, sitemap and robots configuration. **Implemented.**
Customer booking experience
- Select a package and available departure.
- Select traveller count and supported options.
- Enter primary traveller and contact details.
- Review an itemized price summary.
- Submit a booking and proceed to the configured payment provider.
- View a clear success, pending or failure state.
- Receive a booking reference and confirmation after the server
  verifies payment.
Customer accounts and booking history are planned features; implement
them only once the authentication and account requirements are agreed.
Admin dashboard
A protected admin dashboard is planned for authorized staff to:
- Create, update, publish, unpublish and archive packages.
- Manage package images, descriptions and itineraries.
- Create departures and configure capacity.
- View bookings and search/filter by reference, customer, package or
  date.
- Review payment status and refund status.
- Manage vehicle information and rental enquiries.
- Export appropriate booking reports to CSV or Excel.
Administrative actions must be authenticated, authorized and auditable.
Planned Technology Stack
The intended stack, subject to confirmation against the actual
repository, is:
  Area                                Planned technology
  Web application                     Next.js with App Router

  UI                                  React

  Language                            TypeScript

  Styling                             Tailwind CSS

  Database                            Supabase PostgreSQL

  Authentication                      Supabase Auth

  Payments                            Razorpay (India), subject to
merchant onboarding

  Version control                     Git and GitHub
Hosting                             A hosting provider whose plan
permits commercial use and supports
the chosen Next.js deployment
Do not assume these dependencies are already installed. Check
package.json, lockfiles and the existing source before changing the
stack.
Architecture Principles
The codebase should remain understandable to developers who have not
worked on the project before.
- Separate presentation components from business rules and data
  access.
- Keep payment provider integration isolated from booking UI.
- Validate all untrusted input on the server.
- Use shared TypeScript types for domain entities and API contracts.
- Keep database schema changes in version-controlled migrations.
- Use clear, consistent naming and small, focused modules.
- Avoid duplicated logic, oversized components and unnecessary
  dependencies.
- Document important architectural decisions.
- Keep secrets out of source control.
- Do not introduce additional frameworks or services without a clear
  need.
The database should be the source of truth for packages, departures,
capacity, bookings and payment status. Spreadsheet exports may be
provided for reporting, but spreadsheets must not be used as the live
booking database.
Booking and Payment Workflow
The intended production workflow is:
1. The customer selects a package, departure and traveller count.
2. The server validates that the departure is bookable and calculates
   the amount using trusted database values.
3. The server safely reserves capacity or creates a time-limited
   booking hold to prevent overbooking.
4. A pending booking and payment order are created.
5. The customer completes checkout with the payment provider.
6. The server verifies the provider signature and/or a verified
   webhook.
7. Payment events are processed idempotently.
8. The booking is confirmed only after authoritative server-side
   payment verification.
9. Failed, expired, cancelled and refunded payments update the relevant
   records without losing the audit trail.
Booking status and payment status should be separate fields. Do not
trust a browser redirect, client-side status, screenshot or
user-submitted payment reference as proof of payment.

The implementation must account for concurrent attempts to reserve the
final available seats, duplicate requests, delayed webhooks, abandoned
checkout sessions and refund reconciliation.
Security Requirements
- Store secrets in environment variables and deployment secret
  storage.
- Commit an .env.example containing placeholders only; never commit
  .env files.
- Never expose a Supabase service-role key or payment secret in
  browser code.
- Enable and test Supabase Row Level Security for tables exposed to
  client access.
- Restrict admin access using server-side authorization, not just
  hidden UI elements.
- Validate and sanitize input at server boundaries.
- Apply appropriate rate limits to authentication, booking and enquiry
  endpoints.
- Verify payment signatures and webhook authenticity on the server.
- Avoid storing card data or other payment credentials.
- Minimize access to customer personal information.
- Maintain secure logs without recording secrets or unnecessary
  sensitive data.
Getting Started
The exact commands depend on the dependencies and scripts present in the
repository. First inspect the project files.

For a Next.js application, the typical local workflow is:
# Clone the repository
git clone https://github.com/OmShelar2004/shri-swami-travels.git
cd shri-swami-travels

# Install dependencies using the package manager indicated by the lockfile
npm install

# Configure local environment variables
cp .env.example .env.local

# Start the development server (if this script exists)
npm run dev
Then open http://localhost:3000.

Use the package manager and commands that match the committed lockfile
and package.json. Do not run database migrations or connect to
production services until the local environment is configured and the
migration has been reviewed.
Prerequisites
- Node.js version supported by the installed Next.js version.
- npm, pnpm or another package manager matching the repository
  lockfile.
- Git.
- Supabase project credentials for database/auth development, once
  integrated.
- Razorpay test credentials for payment integration, once integrated.
Environment Configuration
Create a local .env.local file based on .env.example. The following
names are examples of likely configuration values; align them with the
actual implementation before use:
# Supabase — public project configuration
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=

# Server-only secrets — never expose to the browser
SUPABASE_SERVICE_ROLE_KEY=

# Razorpay — server-side secret must remain private
RAZORPAY_KEY_ID=
RAZORPAY_KEY_SECRET=
RAZORPAY_WEBHOOK_SECRET=

# Application
NEXT_PUBLIC_SITE_URL=http://localhost:3000
Only expose values prefixed with NEXT_PUBLIC_ when they are explicitly
safe for browser use. The Supabase service-role key and Razorpay secrets
must only be used in trusted server-side code. Never commit real
credentials.
Testing and Quality
Testing should cover both expected and failure scenarios.

Recommended coverage:
- Unit tests for price calculations, validation and booking rules.
- Integration tests for database operations and authorization.
- Payment tests using the provider's test environment.
- End-to-end tests for package discovery, booking and checkout.
- Tests for payment failure, duplicate webhook delivery and abandoned
  checkout.
- Concurrency tests for the final available seats.
- Admin authorization and customer-data access tests.
- Responsive layout, accessibility and cross-browser checks.
Before merging changes, run:

```bash
npm run check
```

This runs the production dependency audit, automated tests, ESLint, and the
production build. The same checks run in GitHub Actions on pushes, pull
requests, and a weekly schedule.
Development Workflow
- Keep main stable.
- Use focused feature branches for changes.
- Make small commits with descriptive messages.
- Review diffs before merging.
- Update documentation when setup, architecture, environment variables
  or workflows change.
- Do not commit secrets, customer records, generated build output or
  local environment files.
- Record known limitations and unresolved business decisions.
Business Information to Confirm
Before production launch, obtain written confirmation of:
- Official business name, logo, address and service area.
- Which contact number receives customer enquiries and booking
  notifications.
- Current package descriptions, prices, dates, itineraries and
  inclusions.
- Departure capacity and seat allocation rules.
- Vehicle specifications, rental prices and availability.
- Pickup/drop locations and operating schedules.
- Child pricing and traveller categories.
- Payment, cancellation, rescheduling and refund policies.
- Whether full payment or an advance deposit is required.
- Merchant onboarding and settlement account details.
- Privacy policy and customer-data retention requirements.
Do not publish sample prices, placeholder reviews, invented hotel
details or unverified availability.
Project Roadmap
1. **Completed:** public website, destination/fleet/package browsing, enquiry
   UI, cinematic hero, multilingual structure, SEO foundation, security
   headers, quality automation, and secret scanning.
2. **Completed and tested on the Supabase test project:** Supabase initial/booking
   foundation and inventory-engine migrations. Not yet applied to production.
3. **Completed in code (Milestone 3):** core booking backend: booking creation,
   server-side pricing, snapshots, statuses, idempotency, customer access, booking
   limits, email sign-in, booking and My-bookings pages (behind a switch), and tests. SQL integration tests pass locally and on the Supabase test project.
4. **Next booking milestone (Milestone 4):** Razorpay test-mode orders for the
   initial amount, signature and webhook verification, and the payment-driven
   status changes (`BALANCE_PENDING` / `CONFIRMED`, `payment_status`).
5. **Future booking milestones:** balance payments and reminders, cancellation review, refunds, and an authenticated
   admin experience (departures, inventory rows, pricing rules).
6. **Launch readiness:** stakeholder-approved content/policies, Supabase
   production configuration, durable bot protection/rate limiting, domain,
   hosting, backups, monitoring, Google Search Console, accessibility/mobile
   QA, and performance testing.
Contact
Shri Swami Travels
Phone: 9323923183 | 9324923183 | 9076024545

For business enquiries, package confirmation and operational details,
contact the travel business directly.
This document describes the intended project based on the currently
supplied business requirements. Update it as the implementation evolves,
and remove or revise any planned feature that is not actually
delivered.

## Security

Never commit `.env.local`, Supabase service-role keys, Razorpay secret keys, or customer exports. Payment amounts and booking confirmation will be determined and verified on the server in later milestones.
