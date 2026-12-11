# Local verification

Chromium ran against isolated localhost previews with synthetic public listing data and external requests blocked. Browser writes were blocked, including OTP and enquiry requests. The preview used a local Arial fallback for Manrope.

The final matrix covered the homepage, Buy listing view with Rent and 4+ BHK active, a property detail view, Login and Pricing. At 320×800, 360×800, 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1440×900, 1920×1080 and 2560×1440, each page matched document and viewport width. The matrix recorded no unexpected console errors or hydration warnings. [50 browser results](after.json)

Focused verification checked search focus and submission, gallery focus wrapping and restoration, photo arrows and Escape, breadcrumb destinations and browser metadata for all four listing purposes, crawler markup and fallback metadata, both email validation messages, computed contrast, and pricing tab navigation and copy. The default Get OTP contrast is 5.72:1, its measured hover contrast exceeded 7:1, and the placeholder measured 4.76:1. The locality cards retained zero horizontal overflow with double-sized text at 320px. [Focused results](focused.json)

Spot checks covered the Reva launcher, desktop menu keyboard interaction, drawer dismissal, tablet hero proportions, Projects empty state, purpose-specific listing title, tablet Budget reachability and encoded 4+ BHK with the minimum API parameter.

TypeScript, production build and `git diff --check` passed. The package had no standalone lint script or ESLint configuration. [Production build log](build.log)

| Evidence | Baseline | Patched |
| --- | --- | --- |
| Homepage at 320px | [Before](before-home-320x800.png) | [After](after-home-320x800.png) |
| Locality cards at 320px | [Before](before-localities-320x800.png) | [After](after-localities-320x800.png) · [Double text size](after-localities-320x800-double-text.png) |
| Login at 320px | [Before](before-login-320x800.png) | [After](after-login-320x800.png) |
| Owner onboarding | [Before](before-pricing-owner.png) | [After](after-pricing-owner.png) |
| Property detail | [Before](before-detail-1440x900.png) | [After](after-detail-1440x900.png) · [Gallery interaction](after-gallery.png) |
