# Bechedaw requirements audit

Source: Assignment 10 PDF supplied with the project (17 pages), compared with the current client and server source. Audit date 25 December 2026.

## How to read this

- [x] Implemented in source or verified as explicitly stated. A source check alone does not prove production behavior.
- [ ] **Partial** means some of the requirement exists and the remaining work is described.
- [ ] **Missing** means the requested capability was not found.
- [ ] **Verify** means the implementation exists but the stated evidence or environment still needs checking.

## Release status

Client and server are deployed on Vercel. The public catalog contains five approved, clearly labeled demo listings. Builds, lint, type checking and an isolated replica-set workflow test pass. Real gateway settlement, Gemini and full authenticated browser workflows remain unverified. Production provider credentials were not present in the Vercel environment variable listing.

## 1. Submission, deployment and design · PDF pages 3 and 16

- [x] Project name and purpose documented in root README.
- [x] README contains frontend and backend URLs.
- [x] README lists features, stack and demo credentials for all three roles.
- [x] Documented admin, seller and buyer demo accounts signed in successfully through the production auth API.
- [x] Client README lists packages and local setup.
- [x] Client public API configuration uses environment variables.
- [x] MongoDB credentials and provider keys are read from server environment variables.
- [ ] **Verify** Production secrets are configured correctly and rotated if exposed.
- [x] Created 28 separately scoped client feature commits covering the completed UI and deployment setup. The later account-verification change is also committed.
- [ ] **Verify** Server history has 27 commits touching server, including shared and housekeeping commits. Recent scoped commits cover documents, moderation, payments and tests. Meaningfulness remains subject to evaluation.
- [x] Custom visual identity, consistent palette, typography and component styles are present.
- [ ] **Verify** Recruiter-facing design quality, contrast and originality across screen sizes with a visual review.
- [x] Marketplace design is independently implemented.
- [x] Live frontend routes /about, /contact, /listings, /sign-in, /dashboard and /assistant returned HTTP 200 after deployment.
- [x] Live API /health and /health/ready returned HTTP 200; readiness reported the database connected.
- [x] Live public categories and listings endpoints returned HTTP 200.
- [x] Five labeled demo listings were created and approved using the documented demo accounts. Three were featured. The live catalog and detail page were inspected in the browser.
- [x] Live API returned the expected allowed origin and credentialed CORS headers for the documented frontend origin.
- [ ] **Verify** Browser sign-in, session cookies and authorization across deployed origins for all roles.
- [ ] **Verify** Refresh private and dynamic routes while signed in on the deployed build.
- [ ] **Verify** Production payment callbacks, webhook delivery, provider configuration and real checkout.
- [ ] **Verify** Public route HTTP checks passed and the mobile catalog and detail page rendered. One readiness request returned 503; subsequent readiness and catalog checks returned 200. Full browser console coverage remains unverified.

## 2. Data design · PDF pages 4–5

The server uses its own uppercase enums, reference names and integer paisa amounts. The client follows those contracts.

- [x] Users collection with identity, role, seller status, ban status and profile fields.
- [x] Categories collection with name, description, image, active flag and listing counts.
- [x] Listings collection with images, category, condition, location, seller, price, moderation status, feature flag and views.
- [x] Orders collection with buyer, seller, item snapshots, totals, delivery address and status history.
- [x] Payments collection with unique transaction IDs, provider, amount and status.
- [x] Reviews collection with order, listing, seller, reviewer, rating and comment.
- [x] Seller applications collection with user, business details, document reference and decision metadata.
- [x] Wishlist and notification collections also exist, along with audit logs.
- [x] Seller approval gate protects listing and seller-only endpoints.
- [x] Orders preserve historical item details when listings are archived.
- [x] Payment status is separate from order status.
- [ ] **Partial** PDF describes sold and active listing states. Server represents public listings as APPROVED plus availability, and derives sold counts from paid orders. Confirm the evaluator accepts this mapping.

## 3. Navigation and footer · PDF pages 5–6

- [x] Bechedaw logo and name.
- [x] Home, browse, categories, about and contact navigation.
- [x] Navbar product search routes to server-backed search.
- [x] Login and registration links for guests.
- [x] Signed-in avatar and account menu.
- [x] Dashboard, orders, profile, sign-out and seller listing access through account navigation or dashboard links.
- [x] Responsive mobile hamburger navigation.
- [x] Footer logo, description and quick links.
- [x] About, contact and terms pages linked from footer.
- [x] Support email link and Bangladesh service information.
- [x] X icon and social sharing links.
- [ ] **Partial** Social links share Bechedaw. Official social account URLs were not supplied.
- [x] Newsletter subscription UI preview, as requested for UI only.
- [x] Copyright notice.

## 4. Pages and access · PDF pages 5–6

- [x] Home page.
- [x] Browse listings and listing detail pages.
- [x] Category browsing page.
- [x] About and contact pages.
- [x] Login and registration pages.
- [x] Become a seller application and status page.
- [x] Buyer dashboard, orders, review and profile pages.
- [x] Seller dashboard, listings, sales, purchases and profile access.
- [x] Admin dashboard and management pages.
- [x] Custom 404 page.
- [x] Unauthorized page and role restriction messages.
- [x] Private screens use client guards and protected server endpoints.
- [x] Local production route smoke checks returned 200 for tested pages and 404 for an unknown route.

## 5. Authentication and seller onboarding · PDF pages 6–7 and 15

- [x] Better Auth with MongoDB adapter and JWT plugin.
- [x] Registration supports name, email, password and optional profile image.
- [x] Buyer or seller role selection.
- [x] Buyer starts as USER.
- [x] Seller registration starts as SELLER with PENDING status.
- [x] Password minimum 6 characters with uppercase and lowercase enforced on server and client.
- [x] Required form fields and email format validation.
- [x] Unique email handling provided by Better Auth.
- [x] Sign-in with email and password.
- [x] Error and success feedback for sign-in and registration.
- [x] Session cookie and JWT refresh on reload are implemented.
- [ ] **Verify** Session persistence and logout in a real browser under production cookie policies.
- [x] Sign-out clears local access token and calls Better Auth sign-out.
- [x] Existing user seller application form collects business name, description and document reference or upload.
- [x] Admin can approve or reject applications and users receive in-app notifications.
- [x] Rejected applicant can reapply.
- [x] Admin can promote an existing user to approved seller.
- [x] Pending sellers cannot create listings. Isolated API test passed.
- [x] JWT verification and database-backed role and ban checks.
- [x] Protected API ownership checks for orders, listings, wishlist, reviews and profiles.
- [x] Buyer access to admin API was rejected in isolated testing.
- [ ] **Verify** Cross-user access tests for every protected resource and session expiry in the deployed environment.
- [x] Pending sellers can update business details and their document reference through PATCH /seller/application/me.
- [ ] Google sign-in is optional and was not implemented.

## 6. Home page · PDF pages 7–8

- [x] Hero heading, description and original marketplace illustration.
- [x] Start Selling and Explore/Browse Listings calls to action.
- [x] Featured approved listings loaded from the API.
- [x] Listing cards show image, title, description, price, category, condition and location.
- [x] View details link.
- [x] Skeleton, error and empty states.
- [x] Four steps covering registration, listing/browsing, payment and delivery/review.
- [x] Interactive popular category cards.
- [x] Verified sellers, moderation, payment, reviews and assistant are highlighted in the experience.
- [x] Dynamic testimonials when available.
- [x] Seller call to action section.
- [x] Motion animation, reduced-motion handling, smooth scroll and hover feedback.
- [x] The live catalog contains five demo listings, three of which are featured. Testimonials still require eligible reviews.

## 7. Buyer dashboard · PDF pages 8–9

- [x] Dashboard overview shows total orders, paid spending, wishlist count and review count.
- [x] Recent orders and reviews displayed.
- [x] My Orders lists order number, items, amount, payment and order status.
- [x] Order details show items, seller, delivery details, totals and status history.
- [x] Buyer can confirm delivery after shipping.
- [x] Delivered orders expose review form to the buyer.
- [x] Paid orders offer a receipt view and print action.
- [x] Paid-order receipts offer a dedicated PDF download and browser printing.
- [x] My Reviews supports listing, editing and deleting reviews.
- [x] Review creation requires a delivered order and prevents duplicate reviews.
- [x] One review per order is enforced. A buyer can also review a listing only once across orders.
- [x] Seller application status and profile settings are accessible.
- [x] Profile editing supports name, image, phone and address.
- [x] Dedicated buyer payment history uses /payments/my with status and provider filters.
- [x] Wishlist supports saving, removing and pagination.

## 8. Seller dashboard · PDF pages 9–10

- [x] Approved-seller-only dashboard and pending/suspended status views.
- [x] Overview shows listing counts, orders, paid revenue, pending shipments and recent orders.
- [x] Seller listing table shows title, price, status, views and creation date.
- [x] Create listing form supports title, description, category, condition, price, location and images.
- [x] New listings are pending until admin approval.
- [x] Edit listing details and images.
- [x] Server checks ownership and re-moderates relevant edits.
- [x] Archive/delete action has confirmation and preserves order snapshots.
- [x] Sales view shows buyer, amount, payment and order status.
- [x] Seller can mark eligible orders shipped or delivered.
- [x] Seller purchases use the buyer orders view.
- [x] Seller profile supports business name, description and personal contact details.
- [x] Dedicated seller payment history uses /payments/seller with status and provider filters.
- [ ] **Verify** Editing a listing with an existing confirmed order and stock changes in a full paid workflow.

## 9. Admin dashboard · PDF pages 10–12

- [x] Aggregate user, seller, listing, order and revenue statistics.
- [x] Pending seller applications and approval trends.
- [x] User search by name/email and role filters.
- [x] User details and buyer orders.
- [x] Ban, unban and promote to seller.
- [x] Admin can verify or revoke a non-admin account verification with an audit entry.
- [x] Seller status filters, application approval and rejection.
- [x] Suspend and restore sellers.
- [x] Seller overview with listings and sales.
- [x] Listing search, status, category, condition and sorting.
- [x] Approve/reject, feature/unfeature and archive listings.
- [x] Category create, read, update and delete.
- [x] Category fields include name, description, image and active status.
- [x] Server prevents deleting categories attached to listings.
- [x] Order search, status/payment filters and date range.
- [x] Order details and status actions.
- [x] Refunds call the configured provider and update local records only after confirmed success. Uncertain or failed requests require reconciliation.
- [x] Transaction list and details show transaction, order, parties, amount, provider and status.
- [x] Revenue monitoring and transaction status display.
- [x] Review listing, moderation and deletion.

## 10. Payments · PDF page 12

- [x] Stripe and SSLCommerz initiation endpoints and checkout redirects.
- [x] Server retrieves order totals from the database.
- [x] Payment records have unique transaction IDs.
- [x] Pending, paid, failed, refunded and cancelled payment statuses.
- [x] Stripe webhook signature verification and session verification code.
- [x] SSLCommerz callback validation code.
- [x] Successful verified payment updates order and payment records.
- [x] Server prevents payment initiation for non-pending or already paid orders.
- [x] Unique partial index prevents two PAID records for the same order.
- [x] An active-checkout unique index and session reuse prevent concurrent checkout creation. Ambiguous gateway failures remain locked for reconciliation. Mock Stripe reuse and late verification were tested.
- [x] Buyer can retry an unpaid order from its detail page.
- [x] Stripe and SSLCommerz refund integrations are implemented. Mock Stripe refund and repeat requests passed. Actual settlement and SSLCommerz remain unverified.
- [ ] **Verify** Stripe or SSLCommerz sandbox checkout, cancellation, callback, duplicate delivery and actual settlement.
- [ ] **Verify** Production webhook secrets, gateway support for configured currency and live payment setup.
- [x] New document uploads are encrypted in MongoDB and accessible through an admin-only application endpoint. Ownership and decryption passed isolated tests. Legacy external URLs remain external. Set retention and key-rotation procedures before collecting real IDs.
- [x] Buyer, seller and admin dashboards each have a dedicated payment history or transaction view.

## 11. AI shopping assistant · PDF pages 12, 14–15

- [x] Named Bechedaw assistant with conversational interface.
- [x] User can ask for products with budget, category and location.
- [x] Backend searches real approved available listings and returns recommendation cards.
- [x] Suggested categories and platform FAQ fallback.
- [x] Guidance for buying, selling, payments and reviews.
- [x] Backend routes AI requests and keeps Gemini key in server environment.
- [x] Prompt restricts recommendations to catalog data.
- [x] Loading, error and fallback UI.
- [x] Isolated API test passed for catalog fallback.
- [ ] **Verify** Gemini is configured and responds successfully in production.
- [ ] **Verify** Test hallucination resistance with adversarial prompts and unavailable items. Generated prose is not independently guaranteed factual.

## 12. Search and pagination · PDF page 15

- [x] Backend title and description search.
- [x] Category and condition filters.
- [x] Minimum and maximum price filters in paisa.
- [x] Division, district and area filters.
- [x] Price ascending and descending, newest, oldest and popularity sorting.
- [x] Backend pagination and client page controls.
- [x] MongoDB filtering occurs on the server.
- [x] Isolated API search check passed.
- [ ] **Verify** Multiple pages with a sufficiently populated deployed catalog.

## 13. Analytics · PDF page 16

- [x] MongoDB aggregation endpoints for buyer, seller and admin.
- [x] Seller listing, order and paid revenue totals.
- [x] Monthly seller revenue and admin order/revenue trends.
- [x] Listing status distribution calculated by backend.
- [x] Popular categories by listing count.
- [x] Pending seller application counts and approval trends.
- [x] Aggregation uses match, group, project, lookup and sort.
- [x] Client renders charts from backend statistics.
- [x] Admin overview renders monthly listing trends and a moderation-status breakdown.
- [x] All three analytics endpoints passed isolated API smoke checks.
- [ ] **Verify** Chart accuracy with populated production data.

## 14. Loading, errors, validation and notifications · PDF pages 13–14

- [x] Skeletons/spinners during data loading and authentication.
- [x] Loading states for listing submission and payment initiation.
- [x] Custom 404, access-restricted view and retryable API errors.
- [x] Home/dashboard navigation from error views.
- [x] Client and server validation for forms.
- [x] Listing category, positive price and image validation.
- [x] Server uses stored listing prices for orders.
- [x] Toasts for successful and failed operations.
- [x] In-app notifications for listing decisions and seller application decisions.
- [x] Seller order notifications and buyer payment success notifications.
- [x] Dashboard order status updates.
- [x] Responsive navigation, cards, forms and dashboard layout.
- [ ] **Verify** Mobile catalog layout and filters were visually inspected. Tablet layout and full keyboard accessibility still need review.
- [x] Confirmation dialogs for listing archival and order cancellation.

## 15. Technology stack · PDF page 16

- [x] Next.js App Router, TypeScript and Tailwind CSS.
- [x] Motion for animations.
- [x] shadcn/ui-compatible components are configured in client/components.json. The button uses Radix Slot and class-variance-authority with clsx and tailwind-merge.
- [x] Better Auth, MongoDB adapter and JWT.
- [x] Express, MongoDB, Mongoose and modular TypeScript backend.
- [x] Stripe and SSLCommerz integration code.
- [x] Gemini integration and local fallback code.

## 16. Optional distinction features · PDF page 17

The PDF asks for 2–5 optional features. These are not required for the core score.

- [ ] **Missing** Real-time buyer/seller messaging.
- [x] Wishlist and save for later. The PDF also treats basic wishlist as a core feature, so confirm whether the evaluator counts it toward distinction.
- [ ] **Missing** Wishlist price-drop notifications.
- [x] Receipt view, browser print and dedicated downloadable PDF receipts are implemented.
- [x] Sellers can request featuring of approved listings. Admins review requests and control the feature flag.
- [ ] **Missing** Automated email notifications. In-app notifications exist.

## 17. Verification record

- [x] Client production build, TypeScript and ESLint passed locally.
- [x] Server TypeScript and build passed locally.
- [x] Local production client HTTP route smoke checks passed.
- [x] Isolated local MongoDB/API test created buyer, seller and admin accounts and obtained JWTs.
- [x] Isolated test blocked pending seller listing creation, approved seller and listing, created a category and order, saved a wishlist item and checked buyer admin denial.
- [x] Isolated test checked seller order access, rejected a review before delivery, and exercised assistant fallback and all three analytics endpoints.
- [x] Reproducible workflow.smoke.mjs uses a temporary MongoDB replica set and a test-only Stripe mock. It covers private documents, account verification, promotion requests, payment reuse, verification, refunds and late verification. No real funds move.
- [ ] **Verify** Full browser E2E tests for all roles, approval, paid delivery, reviews and logout.
- [ ] **Verify** Real provider payments, refunds, uploads and Gemini responses.
- [ ] **Verify** Full existing server test suite. Its shell runners use fixed ports, process termination and directory cleanup, so they were not run as-is during this audit.
- [x] Both production deployments were promoted. Public route checks returned HTTP 200 and the live catalog/detail page rendered in the browser.

## Remaining verification before production payments

1. Configure Stripe or SSLCommerz sandbox credentials and webhook secrets in the server environment. Confirm provider currency support and SSLCommerz registered egress IP requirements.
2. Run real sandbox checkout, cancellation, webhook retry and refund settlement tests. Use separate demo accounts for browser sign-in, delivery, reviews and logout.
3. Configure Gemini and image upload provider credentials for live verification. Private document uploads use encrypted database storage.
4. Review document retention and key rotation. Private documents depend on BETTER_AUTH_SECRET, so rotating it requires re-encryption or a migration.
5. Supply official social profile URLs if the assignment requires profile links. Current footer links share the site.
6. Optional distinction features implemented include PDF receipts and seller promotion requests. Wishlist price-drop alerts, messaging and email notifications remain unimplemented.
