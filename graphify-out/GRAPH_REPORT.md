# Graph Report - restamp-website-frontend  (2026-12-01)

## Corpus Check
- 264 files · ~256,214 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: .ico 2, .example 1, (none) 1)

## Summary
- 2123 nodes · 5611 edges · 97 communities (92 shown, 5 thin omitted)
- Extraction: 96% EXTRACTED · 4% INFERRED · 0% AMBIGUOUS · INFERRED: 219 edges (avg confidence: 0.93)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `0638e581`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- subscription-store.ts
- react
- dealer-data.ts
- package.json
- admin-dashboard/properties/page.tsx
- ownerLeads.ts
- dealerPlan.ts
- locations/page.tsx
- lucide-react
- errorMessage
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
- ownerPlan.ts
- buyer.ts
- confirmDialog
- subscriptions/plans/page.tsx
- Worst-Case Catalog
- RESTAMP Website — Remaining Gaps Fix and Verification Report
- client.ts
- Animation Standards Reference
- withRole
- useConversation.ts
- ownerListings.ts
- ownerPublish.ts
- admin-billing.ts
- owner/dashboard/page.tsx
- Write Swift
- getProfile
- Apple Design
- owner.ts
- The Fixes
- RevaChatbot.js
- admin-dashboard/page.tsx
- getSession
- Prototyping Variants
- steps
- clearSession
- subscription.ts
- apiPost
- RecentlyAddedSection.tsx
- Glossary
- mappers.ts
- about-us/page.tsx
- getDealerSubscription
- compilerOptions
- Animation Performance
- next
- Finding Animation Opportunities
- properties.ts
- property-context.tsx
- Removing Animations
- app/layout.tsx
- Animation Audit Playbook
- RESTAMP Website — Full Review, Verification and Git Push Report
- Working With Sonner
- index.js
- RevaChatbot
- Admin API Documentation
- Admin Dashboard Implementation Report
- Subscription Restoration and Implementation Report
- pricing/page.tsx
- Improving Animations
- The list
- apiGet
- app/login/page.tsx
- agent-locations-panel.tsx
- Design Engineering
- chatService.js
- Component Building Principles
- RESTAMP Website — API Integration Fix Report
- ContactUs.tsx
- dashboard-data.ts
- The Animation Decision Framework
- clip-path for Animation
- Performance Rules
- Gesture and Drag Interactions
- confirm-dialog.tsx
- CSS Transform Mastery
- The Sonner Principles (Building Loved Components)
- Spring Animations
- Admin Backend Audit (Restamp-backend)
- Core Philosophy
- Debugging Animations
- Restamp Website — Next.js + Tailwind CSS
- Admin Frontend Audit (restamp-website-clean)

## God Nodes (most connected - your core abstractions)
1. `react` - 140 edges
2. `lucide-react` - 103 edges
3. `next` - 89 edges
4. `errorMessage()` - 53 edges
5. `apiGet()` - 50 edges
6. `getProfile()` - 46 edges
7. `Header()` - 45 edges
8. `getSession()` - 44 edges
9. `Footer()` - 41 edges
10. `withRole()` - 41 edges

## Surprising Connections (you probably didn't know these)
- `Bug 4: `FullFiltersModal` — mixed data sources` --references--> `FullFiltersModal()`  [INFERRED]
  report/WEBSITE_FULL_REVIEW_AND_PUSH_REPORT.md → src/components/property/FullFiltersModal.tsx
- `Authorization` --references--> `apiPostBuyerVisit()`  [INFERRED]
  reports/WEBSITE_REMAINING_GAPS_FIX_AND_VERIFICATION_REPORT.md → src/lib/api/client.ts
- `Authentication and Session Handling` --references--> `handleUnauthorized()`  [INFERRED]
  report/WEBSITE_FULL_REVIEW_AND_PUSH_REPORT.md → src/lib/api/session.ts
- `Subscription and Payment Flows` --references--> `recordCheckout()`  [INFERRED]
  report/WEBSITE_FULL_REVIEW_AND_PUSH_REPORT.md → src/lib/subscription-store.ts
- `Payment States Handled (All Preserved)` --references--> `recordCheckout()`  [INFERRED]
  reports/WEBSITE_REMAINING_GAPS_FIX_AND_VERIFICATION_REPORT.md → src/lib/subscription-store.ts

## Import Cycles
- None detected.

## Communities (97 total, 5 thin omitted)

### Community 0 - "subscription-store.ts"
Cohesion: 0.07
Nodes (80): Business rules that need an owner decision, Current state (read this first), Subscriptions & payments: current state and what's needed, To make this production-grade, D. Conversations and Notifications  |  **PASS**, Admin Notifications (Preserved Unchanged), blank, KINDS (+72 more)

### Community 1 - "react"
Cohesion: 0.06
Nodes (55): react, AdminDashboardLayout(), metadata, AdminDashboardProviders(), SettingsManagementContent(), SettingsManagementPage(), SettingsTab, AdminLayout() (+47 more)

### Community 2 - "dealer-data.ts"
Cohesion: 0.06
Nodes (57): DealerLeadDetailsPage(), fmtDateTime(), toLocalInput(), tone, DealerDashboardPage(), DealerPropertiesPage(), dealerCard, CountUp() (+49 more)

### Community 3 - "package.json"
Cohesion: 0.05
Nodes (43): dependencies, @hugeicons/core-free-icons@^4.3.5, @hugeicons/react@^1.1.10, @icon-park/react@^1.4.2, jspdf@^2.5.2, lucide-react@^0.468.0, next@^15.5.0, react@^19.0.0 (+35 more)

### Community 4 - "admin-dashboard/properties/page.tsx"
Cohesion: 0.10
Nodes (39): PropertyManagementContent(), PropertyManagementPage(), availableAmenities, PropertyAddModal(), PropertyAddModalProps, sampleImages, PropertyDetailModal(), PropertyDetailModalProps (+31 more)

### Community 5 - "ownerLeads.ts"
Cohesion: 0.12
Nodes (43): E. Site Visits  |  **PASS**, Implementation Status: FULLY INTEGRATED, DealerListingLeadDetailsPage(), fmtDateTime(), toLocalInput(), tone, visitLabel, visitTone (+35 more)

### Community 6 - "dealerPlan.ts"
Cohesion: 0.09
Nodes (40): DealerPackagesPage(), inr(), ZONES, DealerPaymentPage(), PaymentMethod, PaymentState, AGENT_ZONES, AgentLocationGroup (+32 more)

### Community 7 - "locations/page.tsx"
Cohesion: 0.10
Nodes (39): blank, DEMAND, IconBtn(), LocationForm(), LocationsPage(), DealerLeadsPage(), ACTIVITY_TABS, ActivityTab (+31 more)

### Community 8 - "lucide-react"
Cohesion: 0.12
Nodes (30): lucide-react, UserManagementContent(), UserManagementPage(), UserAddModal(), UserAddModalProps, UserDetailModal(), UserDetailModalProps, UserEditModal() (+22 more)

### Community 9 - "errorMessage"
Cohesion: 0.13
Nodes (34): API Integration with Backend, Authentication and Session Handling, Bug 1: `PropertyDetailsLoader` — missing `notFound` import path check, Contact Unlocks and Credit Integration, Dealer Functionality and Restrictions, Enquiries and Conversations, Error Handling, Loading States and Responsive UI, Mismatches and Edge Cases (+26 more)

### Community 10 - "invoice-settings/page.tsx"
Cohesion: 0.12
Nodes (32): ACCENTS, Field(), InvoiceTemplatePage(), SAMPLE_PAYMENT, Toggle(), InvoicePage(), InvoiceView(), InvoiceDocument() (+24 more)

### Community 11 - "role-directory.tsx"
Cohesion: 0.12
Nodes (32): BuyersPage(), DealersPage(), OwnersPage(), AdminShell(), ConfirmDialog(), SubscriptionBadge(), ACCOUNT_STATUSES, ACCOUNT_STYLES (+24 more)

### Community 12 - "admin.ts"
Cohesion: 0.09
Nodes (35): EnquiryContext, EnquiryProvider(), fmt(), fromRow(), STATUS, fmtDate(), fromRow(), ROLE (+27 more)

### Community 13 - "PostPropertyWizard.tsx"
Cohesion: 0.09
Nodes (35): OwnerAddPropertyPage(), ageOptions, amenityOptions, availabilityOptions, bhkOptions, Chips(), compressImage(), Counter() (+27 more)

### Community 14 - "Expo Animation Recipes"
Cohesion: 0.06
Nodes (33): Bottom sheet you can drag to dismiss, Collapsing header on scroll, Expo Animation Recipes, Firing something once at a threshold, Keyboard-synced UI, List entrances, Press feedback, Screen transitions (Expo Router) (+25 more)

### Community 15 - "Header"
Cohesion: 0.12
Nodes (25): AboutUsPage(), ContactPage(), metadata, DealerPortalPage(), metadata, groups, HelpCenterPage(), metadata (+17 more)

### Community 16 - "ui.tsx"
Cohesion: 0.18
Nodes (30): ActiveSubscriptionsPage(), STATUSES, PaymentsPage(), VERIFICATIONS, PricingHistoryPage(), ROLE_COLORS, btnDanger, btnPrint (+22 more)

### Community 17 - "RevaChatbot.tsx"
Cohesion: 0.10
Nodes (31): COPY, DataKind, getLocalReply(), KB_EN, KB_TA, KbItem, LANGUAGES, matchKb() (+23 more)

### Community 18 - "Animation Recipes"
Cohesion: 0.06
Nodes (31): Accordion / collapse, Animation Recipes, Button press, Drag to dismiss, Drawer / sheet, Dropdown, popover, menu, select, Hold to confirm, Masking a crossfade that won't settle (+23 more)

### Community 19 - "BuyerSearchPage.tsx"
Cohesion: 0.09
Nodes (29): BuyPage(), metadata, metadata, PropertiesIndexPage(), bhkOptions, buyBudgetOptions, BuyerSearchPage(), DEAL_BY_PURPOSE (+21 more)

### Community 20 - "ownerPlan.ts"
Cohesion: 0.13
Nodes (28): OwnerPaymentsPage(), Method, OwnerPlansPage(), rupees(), Stage, upiApps, Field(), formatDate() (+20 more)

### Community 21 - "buyer.ts"
Cohesion: 0.10
Nodes (28): Bug 2: `buyerEnquiry.ts` — enquiry disabled for local catalogue properties, Bug 3: `PropertyCard` — "View Number" shows error for local properties, Bug 4: `FullFiltersModal` — mixed data sources, Bug 5: `useBuyerActivity` — role assumption, Bugs Identified and Fixes Made, ActivityPage(), activityTypeByTab, ContactEntry() (+20 more)

### Community 22 - "confirmDialog"
Cohesion: 0.15
Nodes (25): EnquiryManagementContent(), EnquiryManagementPage(), confirmDialog(), EnquiryAddModal(), EnquiryAddModalProps, EnquiryDetailModal(), EnquiryDetailModalProps, EnquiryFiltersBar() (+17 more)

### Community 23 - "subscriptions/plans/page.tsx"
Cohesion: 0.15
Nodes (30): PendingAction, PUBLIC_PATH, rolePlansPublic(), ROLES, SubscriptionPlansPage(), OwnerAssistancePlans(), CYCLES, DEFAULT_VALIDITY (+22 more)

### Community 24 - "Worst-Case Catalog"
Cohesion: 0.07
Nodes (28): Collections, Emails, URLs, identifiers, Environment, Images and media, Labels, titles, and copy from data, Numbers and money, People and names, States (+20 more)

### Community 25 - "RESTAMP Website — Remaining Gaps Fix and Verification Report"
Cohesion: 0.07
Nodes (29): Already-Implemented Business Rules, Authorization, Backend Test Coverage (Existing), C. Payments, Classification Summary, Conclusion, Contact Credits (Already Available), Contact Credits Endpoints (Website → Backend) (+21 more)

### Community 26 - "client.ts"
Cohesion: 0.12
Nodes (27): API_BASE_URL, apiDelete(), apiDeleteBuyerSave(), ApiErrorKind, apiGetBuyerCallEvents(), apiGetBuyerEnquiries(), apiGetBuyerEnquiry(), apiGetBuyerListings() (+19 more)

### Community 27 - "Animation Standards Reference"
Cohesion: 0.07
Nodes (26): Aggressive Escalation Triggers, Guidelines, Initial Response, Operating Posture, Part 1 — Findings table (REQUIRED), Part 2 — Verdict (REQUIRED), Remedial Preference Hierarchy, Required Output Format (+18 more)

### Community 28 - "withRole"
Cohesion: 0.13
Nodes (27): Security, Authorization and Sensitive-Data Exposure, 2. API Integration Gap Assessment, A. Authentication and Roles  |  **PASS**, C. Contact Credits  |  **PARTIAL** (backend-governed, frontend correctly responds), G. Dealer Functionality  |  **PASS**, H. Admin Functionality  |  **PASS** (backend-authorized; design preserved), I. Remaining Issues (Not Verified / Blocked), Legend (+19 more)

### Community 29 - "useConversation.ts"
Cohesion: 0.16
Nodes (27): A. Summary, Backend (Confirmed by Source Inspection), E. Conversations and Notifications, Test Results (Classification), Website Integration (Confirmed by Source Inspection), apiGetConversation(), apiGetConversationMessages(), apiGetConversations() (+19 more)

### Community 30 - "ownerListings.ts"
Cohesion: 0.13
Nodes (25): greeting(), Metric(), SpaceDashboard(), Row, Tab, tabOf(), TABS, fromDraft() (+17 more)

### Community 31 - "ownerPublish.ts"
Cohesion: 0.12
Nodes (26): Owner Flow, 4. Verification Results, Build, Manual Flow Checks, Playwright Tests, TypeScript, OwnerListingOut, OwnerListing (+18 more)

### Community 32 - "admin-billing.ts"
Cohesion: 0.12
Nodes (26): BACKEND_ROLE, BackendPlan, BackendRole, BILLING_EVENT, codeFor(), EMPTY, extendSubscription(), iso() (+18 more)

### Community 33 - "owner/dashboard/page.tsx"
Cohesion: 0.18
Nodes (20): greeting(), Metric(), OwnerDashboardPage(), Field(), OwnerProfilePage(), roleOptions, OwnerPropertiesPage(), Row (+12 more)

### Community 34 - "Write Swift"
Cohesion: 0.09
Nodes (22): 10. ARC and object lifetime, 11. Testing — Swift Testing by default, 12. Macros, 13. Logging and debugging, 14. Unsafe code and interop, 15. Modern syntax you should be using, 16. Migrating an existing codebase to Swift 6, 1. Model data with value types (+14 more)

### Community 35 - "getProfile"
Cohesion: 0.17
Nodes (19): Profile and Account Management, DealerDashboardLayout(), dealerNav, NavItem, nav, OwnerDashboardLayout(), CountUp(), howItWorksData (+11 more)

### Community 36 - "Apple Design"
Cohesion: 0.09
Nodes (21): 10. Gesture design details (the "feel" checklist), 11. Frame-level smoothness, 12. Materials & depth — translucency conveys hierarchy, 13. Multimodal feedback — motion + sound + haptics, 14. Reduced motion & accessibility, 15. Typography — optical sizing, tracking, leading, 16. Design foundations — the eight principles, 17. Process (+13 more)

### Community 37 - "owner.ts"
Cohesion: 0.13
Nodes (20): Failure signatures, apiPatch(), deleteOwnerDraft(), deleteOwnerListing(), DraftIn, DraftOut, listOwnerListings(), OwnerLeadOut (+12 more)

### Community 38 - "The Fixes"
Cohesion: 0.09
Nodes (21): 10. Status bar color doesn't match, 11. Right in Chrome, wrong on phone, 1. Hover state stuck after tap, 2. Gray/blue flash on tap, 3. Layout has the wrong height, 4. Page zooms into the input, 5. Tap feels laggy, 6. Pull-to-refresh hijacks scroll (+13 more)

### Community 39 - "RevaChatbot.js"
Cohesion: 0.11
Nodes (5): HIDDEN_ROUTES, LANG_PROMPT, styles, RevaLogo(), RevaOrb()

### Community 40 - "admin-dashboard/page.tsx"
Cohesion: 0.16
Nodes (18): AnalyticsContent(), AnalyticsPage(), DashboardPage(), ListingsChart(), monthlyFromProperties(), MONTHS, parseSubmitted(), SectionHeading() (+10 more)

### Community 41 - "getSession"
Cohesion: 0.20
Nodes (18): Filter, filters, SavedPage(), listSaved(), saveListing(), unsaveListing(), getSession(), loginHref() (+10 more)

### Community 42 - "Prototyping Variants"
Cohesion: 0.10
Nodes (19): Behavior contract, Markup, Reference wiring, Rules, Styles, The Picker, Hard Rules, Initial Response (+11 more)

### Community 43 - "steps"
Cohesion: 0.10
Nodes (20): jobs, test, name, on, pull_request, push, branches, branches (+12 more)

### Community 44 - "clearSession"
Cohesion: 0.12
Nodes (19): A. Repository Information, API Client, Authentication Flow, B. Backend Integration Architecture, C. Feature Integration Matrix, D. Files Modified, E. Mock Data, Environment Configuration (+11 more)

### Community 45 - "subscription.ts"
Cohesion: 0.12
Nodes (15): CreateOrderInput, GatewayOrder, PaymentGateway, VerifiedPaymentEvent, CheckoutInput, SubscriptionSnapshot, AuditEntry, BillingCycle (+7 more)

### Community 46 - "apiPost"
Cohesion: 0.17
Nodes (18): F. Subscriptions and Payments  |  **PASS** (simulated checkout; backend is source of truth), Current Implementation (Simulated, Preserved Unchanged), BuyerPlansPage(), inr(), limitText(), BuyerPlanCard, BuyerPlanStatus, getBuyerPlanStatus() (+10 more)

### Community 47 - "RecentlyAddedSection.tsx"
Cohesion: 0.19
Nodes (17): categories, chennaiLocalities, HomePage(), { props: heroStd }, { props: { srcSet: heroWideSrcSet } }, ExploreLinksSection(), HomeAnimations(), CarouselArrows() (+9 more)

### Community 48 - "Glossary"
Cohesion: 0.11
Nodes (18): Animation Vocabulary, Easing — how speed changes over an animation, Entrances & Exits — how elements appear and disappear, Examples, Feedback & Interaction — responding to the user's actions, Glossary, Initial Response, Instructions (+10 more)

### Community 49 - "mappers.ts"
Cohesion: 0.18
Nodes (18): Buyer Flow, J. Design Preservation, ListingCard, ListingDetail, AREA_UNIT_LABELS, areaLabel(), cardToProperty(), CATEGORY_BY_TYPE (+10 more)

### Community 50 - "about-us/page.tsx"
Cohesion: 0.18
Nodes (13): metadata, values, metadata, privacyMail(), PrivacyPolicyPage(), metadata, RefundPolicyPage(), mail() (+5 more)

### Community 51 - "getDealerSubscription"
Cohesion: 0.19
Nodes (16): DealerAddPropertyPage(), DealerPaymentsPage(), rupees(), shortDate(), statusStyle, DealerProfilePage(), Row(), Section() (+8 more)

### Community 52 - "compilerOptions"
Cohesion: 0.11
Nodes (18): compilerOptions, allowJs, esModuleInterop, incremental, isolatedModules, jsx, lib, module (+10 more)

### Community 53 - "Animation Performance"
Cohesion: 0.11
Nodes (17): Animation Performance, Hard Rules, Initial Response, Operating Posture, Phase 1: Find what animates, Phase 2: Diagnose, Phase 3: Report, React: Don't Animate Through State (+9 more)

### Community 55 - "Finding Animation Opportunities"
Cohesion: 0.12
Nodes (16): 1. Frequency — how often will a user see this?, 2. Purpose — why does this animate?, 3. Speed — can it stay inside budget?, 4. Function — does motion help or hinder here?, Finding Animation Opportunities, Hard Rules, Initial Response, Operating Posture (+8 more)

### Community 56 - "properties.ts"
Cohesion: 0.18
Nodes (12): FeaturedHomesSection(), DealerEnquirySectionProps, FullFiltersModalProps, PropertyCard(), PropertyCardProps, PropertyDetailsViewProps, HugeIcon(), HugeIconProps (+4 more)

### Community 57 - "property-context.tsx"
Cohesion: 0.21
Nodes (16): fmt(), fromRow(), http(), PropertyContext, PropertyContextType, PropertyProvider(), statusOf(), ToastMessage (+8 more)

### Community 58 - "Removing Animations"
Cohesion: 0.12
Nodes (15): Cleanup, Hard Rules, Initial Response, Operating Posture, Part 1 — Removed and reduced, Part 2 — Kept (REQUIRED), Part 3 — Cleanup and verdict, Reducing (+7 more)

### Community 59 - "app/layout.tsx"
Cohesion: 0.19
Nodes (10): manrope, metadata, RootLayout(), AppToaster(), BackToTop(), HIDDEN_PREFIXES, ScrollReveal(), WishlistLimitNotice() (+2 more)

### Community 60 - "Animation Audit Playbook"
Cohesion: 0.15
Nodes (11): 1. Purpose & frequency, 2. Easing & duration, 3. Physicality & origin, 4. Interruptibility, 5. Performance, 6. Accessibility, 7. Cohesion & tokens, 8. Missed opportunities (+3 more)

### Community 61 - "RESTAMP Website — Full Review, Verification and Git Push Report"
Cohesion: 0.14
Nodes (13): Backend Integration Findings, Build, Exact Push Result, Final Git Status and Commit Hash, Initial Git Status, Lint, Remaining Issues Classification, Repository and Branch Details (+5 more)

### Community 62 - "Working With Sonner"
Cohesion: 0.15
Nodes (11): Functions, Sonner API Reference, `toast()` options, `<Toaster />`, Initial Response, Picking the right call, Recipes, Setup (+3 more)

### Community 63 - "index.js"
Cohesion: 0.22
Nodes (7): RevaContext, RevaProvider(), useReva(), COPY, LANGUAGES, QUICK_ACTIONS, REVA_THEME

### Community 64 - "RevaChatbot"
Cohesion: 0.22
Nodes (10): MessageIn(), NATIVE_DRIVER, PulseRing(), styles, TypingDots(), useReducedMotion(), buildWelcome(), RevaChatbot() (+2 more)

### Community 65 - "Admin API Documentation"
Cohesion: 0.18
Nodes (11): Admin API Documentation, Admin team and audit, Billing (read-only, new in this phase), Dashboard and analytics, Enquiries (read-only), Identity, Listings, Users (+3 more)

### Community 66 - "Admin Dashboard Implementation Report"
Cohesion: 0.15
Nodes (12): Admin Dashboard Implementation Report, Authentication and authorization, Database changes, Design preservation, Files changed this phase, Git, Modules, Payments: what's needed for real integration (+4 more)

### Community 67 - "Subscription Restoration and Implementation Report"
Cohesion: 0.17
Nodes (11): 1. Why the subscription pages were empty, 2. Backend (Restamp-backend), 3. Website (restamp-website-clean), 4. Mobile (Restamp-latest), 5. Backend tests, 6. Browser tests (site copy on :3100 + your local backend on :8000, `restamp_dev`), 7. Build, 8. Changed files (+3 more)

### Community 68 - "pricing/page.tsx"
Cohesion: 0.24
Nodes (11): Badge(), buyerPlans, card(), Cta(), dealerPlans, Feature(), inr(), ownerPlans (+3 more)

### Community 69 - "Improving Animations"
Cohesion: 0.18
Nodes (11): Hard Rules, Improving Animations, Initial Response, Invocation Variants, Operating Posture, Phase 1 — Recon (always first), Phase 2 — Audit (parallel), Phase 3 — Vet, prioritize, confirm (+3 more)

### Community 70 - "The list"
Cohesion: 0.18
Nodes (10): Charts, Common mismatches to catch, How to use this, Initial Response, Interaction & performance, Motion & visuals, Picking The Right Library, State & styling (+2 more)

### Community 71 - "apiGet"
Cohesion: 0.27
Nodes (10): B. Contact Credits, Backend Contract (Confirmed by Source Inspection), Backend Dependencies (Already Implemented), Test Results, Website Integration (Confirmed by Source Inspection), apiGet(), apiGetContactCreditHistory(), apiGetContactCredits() (+2 more)

### Community 72 - "app/login/page.tsx"
Cohesion: 0.29
Nodes (9): afterLogin(), asBackendRole(), LoginForm(), LoginPage(), MeOut, OtpRequestOut, roleLabels, TokenOut (+1 more)

### Community 73 - "agent-locations-panel.tsx"
Cohesion: 0.22
Nodes (9): AddResult, AgentLocationsPanel(), blank, Page, RecordRow, Status, validate(), btnSecondary (+1 more)

### Community 74 - "Design Engineering"
Cohesion: 0.22
Nodes (8): Accessibility, Design Engineering, Initial Response, prefers-reduced-motion, Review Checklist, Review Format (Required), Stagger Animations, Touch device hover states

### Community 75 - "chatService.js"
Cohesion: 0.33
Nodes (7): getLocalAiReply(), getResolvedChatUrl(), getResolvedTranscribeUrl(), KNOWLEDGE_BASE_EN, KNOWLEDGE_BASE_TA, sendRevaChat(), transcribeVoice()

### Community 76 - "Component Building Principles"
Cohesion: 0.25
Nodes (8): Animate enter states with @starting-style, Buttons must feel responsive, Component Building Principles, Make popovers origin-aware, Never animate from scale(0), Tooltips: skip delay on subsequent hovers, Use blur to mask imperfect transitions, Use CSS transitions over keyframes for interruptible UI

### Community 77 - "RESTAMP Website — API Integration Fix Report"
Cohesion: 0.25
Nodes (7): 1. Repository and Branch Verification, 3. Files Investigated (No Design Changes), 5. Final Git Status, 6. Report Classification Summary, 7. Manual Push Readiness, 8. Remaining Work (For User / Future Sessions), RESTAMP Website — API Integration Fix Report

### Community 78 - "ContactUs.tsx"
Cohesion: 0.48
Nodes (4): DealerContactPage(), OwnerContactPage(), ContactUs(), SUPPORT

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

### Community 84 - "confirm-dialog.tsx"
Cohesion: 0.40
Nodes (5): ConfirmCard(), ConfirmCardProps, ConfirmDialogHost(), ConfirmTone, Request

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

## Knowledge Gaps
- **5 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `react` connect `react` to `subscription-store.ts`, `dealer-data.ts`, `package.json`, `admin-dashboard/properties/page.tsx`, `ownerLeads.ts`, `dealerPlan.ts`, `locations/page.tsx`, `lucide-react`, `errorMessage`, `invoice-settings/page.tsx`, `role-directory.tsx`, `admin.ts`, `PostPropertyWizard.tsx`, `Header`, `ui.tsx`, `RevaChatbot.tsx`, `BuyerSearchPage.tsx`, `ownerPlan.ts`, `buyer.ts`, `confirmDialog`, `subscriptions/plans/page.tsx`, `useConversation.ts`, `ownerListings.ts`, `admin-billing.ts`, `owner/dashboard/page.tsx`, `getProfile`, `RevaChatbot.js`, `admin-dashboard/page.tsx`, `getSession`, `apiPost`, `RecentlyAddedSection.tsx`, `getDealerSubscription`, `next`, `properties.ts`, `property-context.tsx`, `app/layout.tsx`, `index.js`, `RevaChatbot`, `Admin API Documentation`, `pricing/page.tsx`, `app/login/page.tsx`, `agent-locations-panel.tsx`, `ContactUs.tsx`, `confirm-dialog.tsx`?**
  _High betweenness centrality (0.226) - this node is a cross-community bridge._
- **Should `subscription-store.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0694938440492476 - nodes in this community are weakly interconnected._
- **Why does `lucide-react` connect `lucide-react` to `subscription-store.ts`, `react`, `dealer-data.ts`, `package.json`, `admin-dashboard/properties/page.tsx`, `ownerLeads.ts`, `dealerPlan.ts`, `locations/page.tsx`, `errorMessage`, `invoice-settings/page.tsx`, `role-directory.tsx`, `PostPropertyWizard.tsx`, `Header`, `ui.tsx`, `RevaChatbot.tsx`, `BuyerSearchPage.tsx`, `ownerPlan.ts`, `buyer.ts`, `confirmDialog`, `subscriptions/plans/page.tsx`, `ownerListings.ts`, `owner/dashboard/page.tsx`, `getProfile`, `admin-dashboard/page.tsx`, `getSession`, `apiPost`, `RecentlyAddedSection.tsx`, `about-us/page.tsx`, `getDealerSubscription`, `properties.ts`, `app/layout.tsx`, `Admin API Documentation`, `pricing/page.tsx`, `app/login/page.tsx`, `agent-locations-panel.tsx`, `ContactUs.tsx`, `confirm-dialog.tsx`?**
  _High betweenness centrality (0.071) - this node is a cross-community bridge._
- **Should `react` be split into smaller, more focused modules?**
  _Cohesion score 0.0624048706240487 - nodes in this community are weakly interconnected._
- **Why does `next` connect `next` to `subscription-store.ts`, `react`, `dealer-data.ts`, `package.json`, `admin-dashboard/properties/page.tsx`, `ownerLeads.ts`, `dealerPlan.ts`, `locations/page.tsx`, `lucide-react`, `errorMessage`, `invoice-settings/page.tsx`, `role-directory.tsx`, `PostPropertyWizard.tsx`, `Header`, `ui.tsx`, `RevaChatbot.tsx`, `BuyerSearchPage.tsx`, `ownerPlan.ts`, `buyer.ts`, `confirmDialog`, `ownerListings.ts`, `owner/dashboard/page.tsx`, `getProfile`, `admin-dashboard/page.tsx`, `getSession`, `apiPost`, `RecentlyAddedSection.tsx`, `about-us/page.tsx`, `getDealerSubscription`, `properties.ts`, `app/layout.tsx`, `Admin API Documentation`, `pricing/page.tsx`, `app/login/page.tsx`?**
  _High betweenness centrality (0.059) - this node is a cross-community bridge._
- **Should `dealer-data.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05898021308980213 - nodes in this community are weakly interconnected._
- **Should `package.json` be split into smaller, more focused modules?**
  _Cohesion score 0.05254901960784314 - nodes in this community are weakly interconnected._