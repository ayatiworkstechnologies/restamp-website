# Graph Report - restamp-website-frontend  (2026-12-03)

## Corpus Check
- 256 files · ~253,562 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: .ico 2, .example 1, (none) 1)

## Summary
- 2108 nodes · 5485 edges · 101 communities (96 shown, 5 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 219 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `c75fee6f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- subscription-store.ts
- admin-users-table.tsx
- dealer-data.ts
- package.json
- admin-dashboard/properties/page.tsx
- ownerLeads.ts
- react
- getSession
- lucide-react
- Website Features Reviewed
- invoice-settings/page.tsx
- role-directory.tsx
- admin.ts
- PostPropertyWizard.tsx
- Expo Animation Recipes
- Header
- ui.tsx
- RevaChatbot.tsx
- Animation Recipes
- BuyerSearchPage.tsx
- notifications.ts
- ownerListings.ts
- confirmDialog
- subscriptions/plans/page.tsx
- Worst-Case Catalog
- RESTAMP Website — Remaining Gaps Fix and Verification Report
- client.ts
- Animation Standards Reference
- user-context.tsx
- useConversation.ts
- app/page.tsx
- ownerPublish.ts
- admin-billing.ts
- errorMessage
- Write Swift
- react
- Apple Design
- wishlist.ts
- The Fixes
- RevaChatbot.js
- admin-dashboard/page.tsx
- notify.ts
- Prototyping Variants
- steps
- clearSession
- subscription.ts
- app/plans/page.tsx
- app/page.tsx
- Glossary
- mappers.ts
- next
- dealerPlan.ts
- compilerOptions
- Animation Performance
- providers.tsx
- Finding Animation Opportunities
- ownerPlan.ts
- index.js
- Removing Animations
- dependencies
- Animation Audit Playbook
- RESTAMP Website — Full Review, Verification and Git Push Report
- Working With Sonner
- RevaChatbot
- @playwright/test
- scripts
- Admin Dashboard Implementation Report
- Subscription Restoration and Implementation Report
- pricing/page.tsx
- buyer.ts
- The list
- providers.tsx
- apiGet
- locations/page.tsx
- Design Engineering
- Improving Animations
- Component Building Principles
- RESTAMP Website — API Integration Fix Report
- chatService.js
- dashboard-data.ts
- The Animation Decision Framework
- clip-path for Animation
- Performance Rules
- Gesture and Drag Interactions
- OwnerScreen.tsx
- CSS Transform Mastery
- The Sonner Principles (Building Loved Components)
- Spring Animations
- Admin Backend Audit (Restamp-backend)
- Core Philosophy
- Debugging Animations
- Restamp Website — Next.js + Tailwind CSS
- Admin Frontend Audit (restamp-website-clean)
- @hugeicons/core-free-icons
- Subscriptions & payments: current state and what's needed
- C. Payments
- L. API Endpoints Verified

## God Nodes (most connected - your core abstractions)
1. `react` - 133 edges
2. `lucide-react` - 97 edges
3. `next` - 82 edges
4. `errorMessage()` - 53 edges
5. `apiGet()` - 50 edges
6. `getProfile()` - 49 edges
7. `Header()` - 45 edges
8. `getSession()` - 44 edges
9. `Footer()` - 41 edges
10. `withRole()` - 41 edges

## Surprising Connections (you probably didn't know these)
- `Contact Unlocks and Credit Integration` --references--> `recordCall()`  [INFERRED]
  report/WEBSITE_FULL_REVIEW_AND_PUSH_REPORT.md → src/lib/api/buyer.ts
- `API Client` --references--> `ApiError`  [INFERRED]
  INTEGRATION_REPORT.md → src/lib/api/client.ts
- `Authorization` --references--> `apiPostBuyerVisit()`  [INFERRED]
  reports/WEBSITE_REMAINING_GAPS_FIX_AND_VERIFICATION_REPORT.md → src/lib/api/client.ts
- `Authentication and Session Handling` --references--> `handleUnauthorized()`  [INFERRED]
  report/WEBSITE_FULL_REVIEW_AND_PUSH_REPORT.md → src/lib/api/session.ts
- `Current state (read this first)` --references--> `recordCheckout()`  [INFERRED]
  PAYMENTS.md → src/lib/subscription-store.ts

## Import Cycles
- None detected.

## Communities (101 total, 5 thin omitted)

### Community 0 - "subscription-store.ts"
Cohesion: 0.16
Nodes (38): buildSeedSubscriptions(), addAudit(), assertBillingAdmin(), BILLING_ADMIN_ROLES, canManageBilling(), computeStatus(), deletePlan(), diffPlan() (+30 more)

### Community 1 - "admin-users-table.tsx"
Cohesion: 0.11
Nodes (37): SettingsManagementContent(), SettingsManagementPage(), SettingsTab, AdminUserModal(), AdminUserModalProps, roles, AdminUsersTable(), AdminUsersTableProps (+29 more)

### Community 2 - "dealer-data.ts"
Cohesion: 0.06
Nodes (51): DealerLeadDetailsPage(), fmtDateTime(), toLocalInput(), tone, DealerDashboardPage(), DealerPropertiesPage(), dealerCard, CountUp() (+43 more)

### Community 3 - "package.json"
Cohesion: 0.13
Nodes (20): devDependencies, playwright@1.51.1, postcss@^8.0.0, tailwindcss@^4.0.0, @tailwindcss/postcss@^4.0.0, @types/node@^22.0.0, @types/react@^19.0.0, @types/react-dom@^19.0.0 (+12 more)

### Community 4 - "admin-dashboard/properties/page.tsx"
Cohesion: 0.10
Nodes (40): PropertyManagementContent(), PropertyManagementPage(), availableAmenities, PropertyAddModal(), PropertyAddModalProps, sampleImages, PropertyDetailModal(), PropertyDetailModalProps (+32 more)

### Community 5 - "ownerLeads.ts"
Cohesion: 0.11
Nodes (39): E. Site Visits  |  **PASS**, Implementation Status: FULLY INTEGRATED, OwnerLeadsPage(), statusTone, actionsFor(), OwnerVisitsPage(), TABS, tone (+31 more)

### Community 6 - "react"
Cohesion: 0.11
Nodes (27): react, ActivityPage(), activityTypeByTab, ContactEntry(), formatTime(), TabKey, tabs, dealerNav (+19 more)

### Community 7 - "getSession"
Cohesion: 0.14
Nodes (33): D. Files Modified, Session Management, Security, Authorization and Sensitive-Data Exposure, A. Authentication and Roles  |  **PASS**, G. Dealer Functionality  |  **PASS**, Authentication and Role Persistence (Verified), Session Restoration After Refresh (Verified), asRole() (+25 more)

### Community 8 - "lucide-react"
Cohesion: 0.12
Nodes (30): lucide-react, UserManagementContent(), UserManagementPage(), UserAddModal(), UserAddModalProps, UserDetailModal(), UserDetailModalProps, UserEditModal() (+22 more)

### Community 9 - "Website Features Reviewed"
Cohesion: 0.29
Nodes (7): Authentication and Session Handling, Contact Unlocks and Credit Integration, Enquiries and Conversations, Error Handling, Loading States and Responsive UI, Site Visits, Subscription and Payment Flows, Website Features Reviewed

### Community 10 - "invoice-settings/page.tsx"
Cohesion: 0.13
Nodes (28): ACCENTS, Field(), InvoiceTemplatePage(), SAMPLE_PAYMENT, Toggle(), InvoicePage(), InvoiceView(), InvoiceDocument() (+20 more)

### Community 11 - "role-directory.tsx"
Cohesion: 0.12
Nodes (28): BuyersPage(), DealersPage(), OwnersPage(), AdminShell(), btnDanger, ACCOUNT_STATUSES, ACCOUNT_STYLES, csvCell() (+20 more)

### Community 12 - "admin.ts"
Cohesion: 0.10
Nodes (34): EnquiryContext, EnquiryProvider(), fmt(), fromRow(), STATUS, fmt(), fromRow(), http() (+26 more)

### Community 13 - "PostPropertyWizard.tsx"
Cohesion: 0.10
Nodes (34): OwnerAddPropertyPage(), ageOptions, amenityOptions, availabilityOptions, bhkOptions, Chips(), compressImage(), Counter() (+26 more)

### Community 14 - "Expo Animation Recipes"
Cohesion: 0.06
Nodes (33): Bottom sheet you can drag to dismiss, Collapsing header on scroll, Expo Animation Recipes, Firing something once at a threshold, Keyboard-synced UI, List entrances, Press feedback, Screen transitions (Expo Router) (+25 more)

### Community 15 - "Header"
Cohesion: 0.14
Nodes (21): AboutUsPage(), metadata, values, ContactPage(), metadata, DealerPortalPage(), metadata, groups (+13 more)

### Community 16 - "ui.tsx"
Cohesion: 0.18
Nodes (31): ActiveSubscriptionsPage(), STATUSES, PaymentsPage(), VERIFICATIONS, PricingHistoryPage(), ConfirmCard(), btnPdf, btnPrint (+23 more)

### Community 17 - "RevaChatbot.tsx"
Cohesion: 0.10
Nodes (32): COPY, DataKind, getLocalReply(), KB_EN, KB_TA, KbItem, LANGUAGES, matchKb() (+24 more)

### Community 18 - "Animation Recipes"
Cohesion: 0.06
Nodes (31): Accordion / collapse, Animation Recipes, Button press, Drag to dismiss, Drawer / sheet, Dropdown, popover, menu, select, Hold to confirm, Masking a crossfade that won't settle (+23 more)

### Community 19 - "BuyerSearchPage.tsx"
Cohesion: 0.09
Nodes (30): Bug 4: `FullFiltersModal` — mixed data sources, BuyPage(), metadata, metadata, PropertiesIndexPage(), bhkOptions, buyBudgetOptions, BuyerSearchPage() (+22 more)

### Community 20 - "notifications.ts"
Cohesion: 0.18
Nodes (31): D. Conversations and Notifications  |  **PASS**, Admin Notifications (Preserved Unchanged), blank, KINDS, NotificationsPage(), AdminNotification, Audience, audienceLabel() (+23 more)

### Community 21 - "ownerListings.ts"
Cohesion: 0.11
Nodes (31): Failure signatures, deleteOwnerDraft(), DraftOut, updateOwnerDraft(), discardWizardDraft(), fromDraft(), ResumableDraft, saveWizardDraft() (+23 more)

### Community 22 - "confirmDialog"
Cohesion: 0.13
Nodes (28): EnquiryManagementContent(), EnquiryManagementPage(), ConfirmCardProps, confirmDialog(), ConfirmTone, Request, EnquiryAddModal(), EnquiryAddModalProps (+20 more)

### Community 23 - "subscriptions/plans/page.tsx"
Cohesion: 0.11
Nodes (36): PendingAction, PUBLIC_PATH, rolePlansPublic(), ROLES, SubscriptionPlansPage(), AddResult, AgentLocationsPanel(), blank (+28 more)

### Community 24 - "Worst-Case Catalog"
Cohesion: 0.07
Nodes (28): Collections, Emails, URLs, identifiers, Environment, Images and media, Labels, titles, and copy from data, Numbers and money, People and names, States (+20 more)

### Community 25 - "RESTAMP Website — Remaining Gaps Fix and Verification Report"
Cohesion: 0.07
Nodes (27): Already-Implemented Business Rules, Authorization, Backend (Confirmed by Source Inspection), Backend Test Coverage (Existing), Buyer-Only / Owner-Only / Dealer-Only Endpoints (Verified), Classification Summary, Compatibility Preservation (Verified), Contact Credits (Already Available) (+19 more)

### Community 26 - "client.ts"
Cohesion: 0.11
Nodes (27): API_BASE_URL, apiDeleteBuyerSave(), ApiError, ApiErrorKind, apiGetBuyerCallEvents(), apiGetBuyerEnquiries(), apiGetBuyerEnquiry(), apiGetBuyerListings() (+19 more)

### Community 27 - "Animation Standards Reference"
Cohesion: 0.07
Nodes (26): Aggressive Escalation Triggers, Guidelines, Initial Response, Operating Posture, Part 1 — Findings table (REQUIRED), Part 2 — Verdict (REQUIRED), Remedial Preference Hierarchy, Required Output Format (+18 more)

### Community 28 - "user-context.tsx"
Cohesion: 0.18
Nodes (15): fmtDate(), fromRow(), ROLE, STATUS, tints, UserContext, UserContextType, UserProvider() (+7 more)

### Community 29 - "useConversation.ts"
Cohesion: 0.18
Nodes (24): A. Summary, Test Results (Classification), Website Integration (Confirmed by Source Inspection), apiGetConversationMessages(), apiGetConversations(), apiGetConversationUnreadCount(), apiPostConversation(), apiPostConversationMessage() (+16 more)

### Community 30 - "app/page.tsx"
Cohesion: 0.24
Nodes (9): categories, chennaiLocalities, HomePage(), { props: heroStd }, { props: { srcSet: heroWideSrcSet } }, ExploreLinksSection(), HomeAnimations(), SearchPanel() (+1 more)

### Community 31 - "ownerPublish.ts"
Cohesion: 0.16
Nodes (20): Owner Flow, OwnerListing, AGE_BAND, asksBhk(), asksRooms(), buildOwnerPayload(), CONSTRUCTION, dataUrlToBlob() (+12 more)

### Community 32 - "admin-billing.ts"
Cohesion: 0.11
Nodes (32): ROLE_COLORS, AssignPlanDialog(), BACKEND_ROLE, BackendPlan, BackendRole, BILLING_EVENT, codeFor(), EMPTY (+24 more)

### Community 33 - "errorMessage"
Cohesion: 0.17
Nodes (21): greeting(), Metric(), OwnerDashboardPage(), Field(), OwnerProfilePage(), roleOptions, OwnerPropertiesPage(), Row (+13 more)

### Community 34 - "Write Swift"
Cohesion: 0.09
Nodes (22): 10. ARC and object lifetime, 11. Testing — Swift Testing by default, 12. Macros, 13. Logging and debugging, 14. Unsafe code and interop, 15. Modern syntax you should be using, 16. Migrating an existing codebase to Swift 6, 1. Model data with value types (+14 more)

### Community 35 - "react"
Cohesion: 0.19
Nodes (11): manrope, metadata, RootLayout(), AppToaster(), BackToTop(), HIDDEN_PREFIXES, ConfirmDialogHost(), ScrollReveal() (+3 more)

### Community 36 - "Apple Design"
Cohesion: 0.09
Nodes (21): 10. Gesture design details (the "feel" checklist), 11. Frame-level smoothness, 12. Materials & depth — translucency conveys hierarchy, 13. Multimodal feedback — motion + sound + haptics, 14. Reduced motion & accessibility, 15. Typography — optical sizing, tracking, leading, 16. Design foundations — the eight principles, 17. Process (+13 more)

### Community 37 - "wishlist.ts"
Cohesion: 0.16
Nodes (24): Filter, filters, SavedPage(), CarouselArrows(), PropertyCardSection(), RecentCard(), RecentlyAddedSection(), SectionProps (+16 more)

### Community 38 - "The Fixes"
Cohesion: 0.09
Nodes (21): 10. Status bar color doesn't match, 11. Right in Chrome, wrong on phone, 1. Hover state stuck after tap, 2. Gray/blue flash on tap, 3. Layout has the wrong height, 4. Page zooms into the input, 5. Tap feels laggy, 6. Pull-to-refresh hijacks scroll (+13 more)

### Community 39 - "RevaChatbot.js"
Cohesion: 0.11
Nodes (5): HIDDEN_ROUTES, LANG_PROMPT, styles, RevaLogo(), RevaOrb()

### Community 40 - "admin-dashboard/page.tsx"
Cohesion: 0.16
Nodes (18): AnalyticsContent(), AnalyticsPage(), DashboardPage(), ListingsChart(), monthlyFromProperties(), MONTHS, parseSubmitted(), SectionHeading() (+10 more)

### Community 41 - "notify.ts"
Cohesion: 0.14
Nodes (29): Bug 3: `PropertyCard` — "View Number" shows error for local properties, Dealer Functionality and Restrictions, B. Buyer Functionality  |  **PASS**, FeaturedHomesSection(), DealerEnquirySection(), DealerEnquirySectionProps, FullFiltersModalProps, PropertyCard() (+21 more)

### Community 42 - "Prototyping Variants"
Cohesion: 0.10
Nodes (19): Behavior contract, Markup, Reference wiring, Rules, Styles, The Picker, Hard Rules, Initial Response (+11 more)

### Community 43 - "steps"
Cohesion: 0.10
Nodes (20): jobs, test, name, on, pull_request, push, branches, branches (+12 more)

### Community 44 - "clearSession"
Cohesion: 0.14
Nodes (13): A. Repository Information, API Client, Authentication Flow, B. Backend Integration Architecture, C. Feature Integration Matrix, E. Mock Data, Environment Configuration, F. Security (+5 more)

### Community 45 - "subscription.ts"
Cohesion: 0.09
Nodes (22): InvoiceData, CreateOrderInput, GatewayOrder, PaymentGateway, VerifiedPaymentEvent, base, ownerTiers, SEED_PLANS (+14 more)

### Community 46 - "app/plans/page.tsx"
Cohesion: 0.31
Nodes (10): F. Subscriptions and Payments  |  **PASS** (simulated checkout; backend is source of truth), BuyerPlansPage(), inr(), limitText(), BuyerPlanCard, BuyerPlanStatus, getBuyerPlanStatus(), bypassActivate() (+2 more)

### Community 47 - "app/page.tsx"
Cohesion: 0.18
Nodes (11): Admin API Documentation, Admin team and audit, Billing (read-only, new in this phase), Dashboard and analytics, Enquiries (read-only), Identity, Listings, Users (+3 more)

### Community 48 - "Glossary"
Cohesion: 0.11
Nodes (18): Animation Vocabulary, Easing — how speed changes over an animation, Entrances & Exits — how elements appear and disappear, Examples, Feedback & Interaction — responding to the user's actions, Glossary, Initial Response, Instructions (+10 more)

### Community 49 - "mappers.ts"
Cohesion: 0.18
Nodes (18): Buyer Flow, J. Design Preservation, ListingCard, ListingDetail, AREA_UNIT_LABELS, areaLabel(), cardToProperty(), CATEGORY_BY_TYPE (+10 more)

### Community 50 - "next"
Cohesion: 0.07
Nodes (17): nextConfig, next, DealerContactPage(), OwnerContactPage(), metadata, privacyMail(), PrivacyPolicyPage(), metadata (+9 more)

### Community 51 - "dealerPlan.ts"
Cohesion: 0.06
Nodes (63): DealerDashboardLayout(), DealerPaymentsPage(), rupees(), shortDate(), statusStyle, DealerProfilePage(), Row(), Section() (+55 more)

### Community 52 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 53 - "Animation Performance"
Cohesion: 0.11
Nodes (17): Animation Performance, Hard Rules, Initial Response, Operating Posture, Phase 1: Find what animates, Phase 2: Diagnose, Phase 3: Report, React: Don't Animate Through State (+9 more)

### Community 54 - "providers.tsx"
Cohesion: 0.18
Nodes (12): 2. API Integration Gap Assessment, C. Contact Credits  |  **PARTIAL** (backend-governed, frontend correctly responds), H. Admin Functionality  |  **PASS** (backend-authorized; design preserved), I. Remaining Issues (Not Verified / Blocked), Legend, AdminDashboardLayout(), metadata, AdminDashboardProviders() (+4 more)

### Community 55 - "Finding Animation Opportunities"
Cohesion: 0.12
Nodes (16): 1. Frequency — how often will a user see this?, 2. Purpose — why does this animate?, 3. Speed — can it stay inside budget?, 4. Function — does motion help or hinder here?, Finding Animation Opportunities, Hard Rules, Initial Response, Operating Posture (+8 more)

### Community 56 - "ownerPlan.ts"
Cohesion: 0.09
Nodes (41): Profile and Account Management, afterLogin(), asBackendRole(), asLoginRole(), BACKEND_ROLE, fromBackendRole(), LoginForm(), LoginPage() (+33 more)

### Community 57 - "index.js"
Cohesion: 0.22
Nodes (7): RevaContext, RevaProvider(), useReva(), COPY, LANGUAGES, QUICK_ACTIONS, REVA_THEME

### Community 58 - "Removing Animations"
Cohesion: 0.12
Nodes (15): Cleanup, Hard Rules, Initial Response, Operating Posture, Part 1 — Removed and reduced, Part 2 — Kept (REQUIRED), Part 3 — Cleanup and verdict, Reducing (+7 more)

### Community 59 - "dependencies"
Cohesion: 0.17
Nodes (12): dependencies, @icon-park/react@^1.4.2, jspdf@^2.5.2, lucide-react@^0.468.0, next@^15.5.0, react@^19.0.0, react-dom@^19.0.0, sonner@^2.0.8 (+4 more)

### Community 60 - "Animation Audit Playbook"
Cohesion: 0.15
Nodes (11): 1. Purpose & frequency, 2. Easing & duration, 3. Physicality & origin, 4. Interruptibility, 5. Performance, 6. Accessibility, 7. Cohesion & tokens, 8. Missed opportunities (+3 more)

### Community 61 - "RESTAMP Website — Full Review, Verification and Git Push Report"
Cohesion: 0.14
Nodes (13): Backend Integration Findings, Build, Exact Push Result, Final Git Status and Commit Hash, Initial Git Status, Lint, Remaining Issues Classification, Repository and Branch Details (+5 more)

### Community 62 - "Working With Sonner"
Cohesion: 0.15
Nodes (11): Functions, Sonner API Reference, `toast()` options, `<Toaster />`, Initial Response, Picking the right call, Recipes, Setup (+3 more)

### Community 63 - "RevaChatbot"
Cohesion: 0.22
Nodes (10): MessageIn(), NATIVE_DRIVER, PulseRing(), styles, TypingDots(), useReducedMotion(), buildWelcome(), RevaChatbot() (+2 more)

### Community 65 - "scripts"
Cohesion: 0.50
Nodes (4): scripts, build, dev, start

### Community 66 - "Admin Dashboard Implementation Report"
Cohesion: 0.15
Nodes (12): Admin Dashboard Implementation Report, Authentication and authorization, Database changes, Design preservation, Files changed this phase, Git, Modules, Payments: what's needed for real integration (+4 more)

### Community 67 - "Subscription Restoration and Implementation Report"
Cohesion: 0.17
Nodes (11): 1. Why the subscription pages were empty, 2. Backend (Restamp-backend), 3. Website (restamp-website-clean), 4. Mobile (Restamp-latest), 5. Backend tests, 6. Browser tests (site copy on :3100 + your local backend on :8000, `restamp_dev`), 7. Build, 8. Changed files (+3 more)

### Community 68 - "pricing/page.tsx"
Cohesion: 0.14
Nodes (23): Badge(), buyerPlans, card(), ComparePlans(), Cta(), dealerPlans, FAQS, Feature() (+15 more)

### Community 69 - "buyer.ts"
Cohesion: 0.10
Nodes (30): Bug 1: `PropertyDetailsLoader` — missing `notFound` import path check, Bug 2: `buyerEnquiry.ts` — enquiry disabled for local catalogue properties, Bug 5: `useBuyerActivity` — role assumption, Bugs Identified and Fixes Made, Mismatches and Edge Cases, metadata, PropertyDetailPage(), PropertyDetailsLoader() (+22 more)

### Community 70 - "The list"
Cohesion: 0.18
Nodes (10): Charts, Common mismatches to catch, How to use this, Initial Response, Interaction & performance, Motion & visuals, Picking The Right Library, State & styling (+2 more)

### Community 71 - "providers.tsx"
Cohesion: 0.18
Nodes (15): API Integration with Backend, AdminLayout(), metadata, AdminLayout(), metadata, AdminAuthContext, AdminAuthProvider(), toAdminSession() (+7 more)

### Community 72 - "apiGet"
Cohesion: 0.21
Nodes (12): B. Contact Credits, Backend Contract (Confirmed by Source Inspection), Backend Dependencies (Already Implemented), Test Results, Website Integration (Confirmed by Source Inspection), getAdminDashboard(), apiGet(), apiGetContactCreditHistory() (+4 more)

### Community 73 - "locations/page.tsx"
Cohesion: 0.11
Nodes (35): blank, DEMAND, IconBtn(), LocationForm(), LocationsPage(), DealerLeadsPage(), ACTIVITY_TABS, ActivityTab (+27 more)

### Community 74 - "Design Engineering"
Cohesion: 0.22
Nodes (8): Accessibility, Design Engineering, Initial Response, prefers-reduced-motion, Review Checklist, Review Format (Required), Stagger Animations, Touch device hover states

### Community 75 - "Improving Animations"
Cohesion: 0.18
Nodes (11): Hard Rules, Improving Animations, Initial Response, Invocation Variants, Operating Posture, Phase 1 — Recon (always first), Phase 2 — Audit (parallel), Phase 3 — Vet, prioritize, confirm (+3 more)

### Community 76 - "Component Building Principles"
Cohesion: 0.25
Nodes (8): Animate enter states with @starting-style, Buttons must feel responsive, Component Building Principles, Make popovers origin-aware, Never animate from scale(0), Tooltips: skip delay on subsequent hovers, Use blur to mask imperfect transitions, Use CSS transitions over keyframes for interruptible UI

### Community 77 - "RESTAMP Website — API Integration Fix Report"
Cohesion: 0.15
Nodes (12): 1. Repository and Branch Verification, 3. Files Investigated (No Design Changes), 4. Verification Results, 5. Final Git Status, 6. Report Classification Summary, 7. Manual Push Readiness, 8. Remaining Work (For User / Future Sessions), Build (+4 more)

### Community 78 - "chatService.js"
Cohesion: 0.33
Nodes (7): getLocalAiReply(), getResolvedChatUrl(), getResolvedTranscribeUrl(), KNOWLEDGE_BASE_EN, KNOWLEDGE_BASE_TA, sendRevaChat(), transcribeVoice()

### Community 79 - "dashboard-data.ts"
Cohesion: 0.29
Nodes (6): activities, approvalQueue, monthlyListings, properties, Property, PropertyStatus

### Community 80 - "The Animation Decision Framework"
Cohesion: 0.33
Nodes (6): 1. Should this animate at all?, 2. What is the purpose?, 3. What easing should it use?, 4. How fast should it be?, Perceived performance, The Animation Decision Framework

### Community 81 - "clip-path for Animation"
Cohesion: 0.33
Nodes (6): clip-path for Animation, Comparison sliders, Hold-to-delete pattern, Image reveals on scroll, Tabs with perfect color transitions, The inset shape

### Community 82 - "Performance Rules"
Cohesion: 0.33
Nodes (6): CSS animations beat JS under load, CSS variables are inheritable, Motion hardware acceleration caveat, Only animate transform and opacity, Performance Rules, Use WAAPI for programmatic CSS animations

### Community 83 - "Gesture and Drag Interactions"
Cohesion: 0.33
Nodes (6): Damping at boundaries, Friction instead of hard stops, Gesture and Drag Interactions, Momentum-based dismissal, Multi-touch protection, Pointer capture for drag

### Community 84 - "OwnerScreen.tsx"
Cohesion: 0.38
Nodes (6): CountUp(), howItWorksData, HowItWorksSteps(), Intent, OwnerScreen(), propertyOptions

### Community 85 - "CSS Transform Mastery"
Cohesion: 0.40
Nodes (5): 3D transforms for depth, CSS Transform Mastery, scale() scales children too, transform-origin, translateY with percentages

### Community 86 - "The Sonner Principles (Building Loved Components)"
Cohesion: 0.40
Nodes (5): Asymmetric enter/exit timing, Cohesion matters, Review your work the next day, The opacity + height combination, The Sonner Principles (Building Loved Components)

### Community 87 - "Spring Animations"
Cohesion: 0.40
Nodes (5): Interruptibility advantage, Spring Animations, Spring-based mouse interactions, Spring configuration, When to use springs

### Community 88 - "Admin Backend Audit (Restamp-backend)"
Cohesion: 0.40
Nodes (4): Admin Backend Audit (Restamp-backend), Existing architecture (reused, not duplicated), Existing issue (not changed, as instructed), Operation classification

### Community 89 - "Core Philosophy"
Cohesion: 0.50
Nodes (4): Beauty is leverage, Core Philosophy, Taste is trained, not innate, Unseen details compound

### Community 90 - "Debugging Animations"
Cohesion: 0.50
Nodes (4): Debugging Animations, Frame-by-frame inspection, Slow motion testing, Test on real devices

### Community 91 - "Restamp Website — Next.js + Tailwind CSS"
Cohesion: 0.50
Nodes (3): Notes, Restamp Website — Next.js + Tailwind CSS, Run

### Community 92 - "Admin Frontend Audit (restamp-website-clean)"
Cohesion: 0.50
Nodes (3): Admin Frontend Audit (restamp-website-clean), Architecture found, Pages

### Community 97 - "@hugeicons/core-free-icons"
Cohesion: 0.33
Nodes (4): @hugeicons/core-free-icons@^4.3.5, @hugeicons/react@^1.1.10, @hugeicons/core-free-icons, @hugeicons/react

### Community 98 - "Subscriptions & payments: current state and what's needed"
Cohesion: 0.40
Nodes (4): Business rules that need an owner decision, Current state (read this first), Subscriptions & payments: current state and what's needed, To make this production-grade

### Community 99 - "C. Payments"
Cohesion: 0.40
Nodes (5): C. Payments, Conclusion, Current Implementation (Simulated, Preserved Unchanged), Payment States Handled (All Preserved), Real Payment Integration Status: BLOCKED BY BACKEND (Intentionally Preserved)

### Community 100 - "L. API Endpoints Verified"
Cohesion: 0.50
Nodes (4): Contact Credits Endpoints (Website → Backend), L. API Endpoints Verified, Messaging Endpoints (Website → Backend), Preserved Endpoints (Unchanged)

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `subscription-store.ts`, `admin-users-table.tsx`, `dealer-data.ts`, `package.json`, `admin-dashboard/properties/page.tsx`, `ownerLeads.ts`, `getSession`, `lucide-react`, `invoice-settings/page.tsx`, `role-directory.tsx`, `admin.ts`, `PostPropertyWizard.tsx`, `Header`, `ui.tsx`, `RevaChatbot.tsx`, `BuyerSearchPage.tsx`, `notifications.ts`, `confirmDialog`, `subscriptions/plans/page.tsx`, `user-context.tsx`, `useConversation.ts`, `app/page.tsx`, `admin-billing.ts`, `errorMessage`, `react`, `wishlist.ts`, `RevaChatbot.js`, `admin-dashboard/page.tsx`, `notify.ts`, `app/plans/page.tsx`, `app/page.tsx`, `next`, `dealerPlan.ts`, `providers.tsx`, `ownerPlan.ts`, `index.js`, `dependencies`, `RevaChatbot`, `pricing/page.tsx`, `buyer.ts`, `providers.tsx`, `locations/page.tsx`, `OwnerScreen.tsx`?**
  _High betweenness centrality (0.198) - this node is a cross-community bridge._
- **Should `admin-users-table.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.10531400966183575 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `lucide-react` to `admin-users-table.tsx`, `dealer-data.ts`, `package.json`, `admin-dashboard/properties/page.tsx`, `ownerLeads.ts`, `react`, `invoice-settings/page.tsx`, `role-directory.tsx`, `PostPropertyWizard.tsx`, `Header`, `ui.tsx`, `RevaChatbot.tsx`, `BuyerSearchPage.tsx`, `notifications.ts`, `confirmDialog`, `subscriptions/plans/page.tsx`, `app/page.tsx`, `admin-billing.ts`, `errorMessage`, `react`, `wishlist.ts`, `admin-dashboard/page.tsx`, `notify.ts`, `app/plans/page.tsx`, `app/page.tsx`, `next`, `dealerPlan.ts`, `providers.tsx`, `ownerPlan.ts`, `dependencies`, `pricing/page.tsx`, `locations/page.tsx`, `OwnerScreen.tsx`?**
  _High betweenness centrality (0.066) - this node is a cross-community bridge._
- **Should `dealer-data.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0648018648018648 - nodes in this community are weakly interconnected._
- **Why does `next` connect `next` to `admin-users-table.tsx`, `dealer-data.ts`, `package.json`, `admin-dashboard/properties/page.tsx`, `react`, `lucide-react`, `invoice-settings/page.tsx`, `role-directory.tsx`, `PostPropertyWizard.tsx`, `Header`, `RevaChatbot.tsx`, `BuyerSearchPage.tsx`, `confirmDialog`, `subscriptions/plans/page.tsx`, `app/page.tsx`, `admin-billing.ts`, `errorMessage`, `react`, `wishlist.ts`, `admin-dashboard/page.tsx`, `notify.ts`, `app/plans/page.tsx`, `app/page.tsx`, `dealerPlan.ts`, `providers.tsx`, `ownerPlan.ts`, `dependencies`, `pricing/page.tsx`, `buyer.ts`, `providers.tsx`, `locations/page.tsx`, `OwnerScreen.tsx`?**
  _High betweenness centrality (0.061) - this node is a cross-community bridge._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._
- **Should `admin-dashboard/properties/page.tsx` be split into smaller, more focused modules?**
  _Cohesion score 0.09647058823529411 - nodes in this community are weakly interconnected._