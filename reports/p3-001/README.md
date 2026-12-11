# P3-001 Tablet Budget filter overflow

**Status. Fixed and verified locally.**

From the small breakpoint onward, the toolbar allowed its two outer items to wrap, but marked both as non-shrinking. The left item contained six controls whose intrinsic widths were driven by their labels and native select options. Once the full Chennai locality list loaded, the left item was wider than the 768px content area. The sort control moved to the next row, but the Budget select remained beyond the viewport.

The shared toolbar now wraps individual controls on mobile and tablet, so Budget and Sort can share a second row. Sort stays left-aligned on phones to keep it clear of Reva at the narrowest width. The desktop keeps its original grouped layout. Select widths are bounded by their available space and retain their existing text and control height. Keyboard focus is visible through a toolbar-only outline. The full-filter modal stays above Reva, keeps Tab within the modal, and restores focus on dismissal.

## Before and after

The local preview used an Arial fallback for Manrope. It reproduced the reported off-screen Budget center with slightly different dimensions from the issue description. All values below are CSS pixels.

| Rent viewport | Client width | Scroll width before → after | Budget left–right before → after | Center hit before → after |
| --- | ---: | ---: | --- | --- |
| 768×1024 | 768 | 875 → 768 | 707.34–875.34 → 24–192 | Miss → Budget |
| 1024×768 | 1024 | 1024 → 1024 | 707.34–875.34 → 696.34–864.34 | Budget → Budget |
| 1440×900 | 1440 | 1440 → 1440 | 837.34–1005.34 → 837.34–1005.34 | Budget → Budget |
| 390×844 | 390 | 390 → 390 | 686.34–854.34 → 24–192 | Off-screen in swipe row → Budget |

The 1440×900 before-and-after screenshots match byte for byte. No horizontal masking rules were added.

## Verification

- All 40 viewport and purpose combinations passed. Root `scrollWidth` matched `clientWidth`. Playwright measured all seven toolbar controls and `elementFromPoint` hit each center.
- Tab and Shift+Tab reached the filters and the Budget focus outline was visible. The native Budget select was activated and dismissed, and Playwright exercised option changes. Native option popup placement is browser-managed.
- Selected purpose, locality, type, BHK, budget and sort survived resizing through 1024×768, 390×844, 320×800, 768×1024 and 1440×900. The URL and request count stayed stable during resizing. The selected filters sent the same mocked API parameters before and after the change.
- The full-filter panel fit the viewport at 320×800, 768×1024 and 1024×768. Its Close and Apply controls were reachable above Reva. Tab, Shift+Tab, Escape, backdrop click, Apply and focus restoration passed.
- Phase 2 regression spot checks passed for Reva, desktop mega-menu focus, the mobile drawer, the tablet hero, the Projects empty state and purpose-specific listing metadata.
- The isolated Chromium run used localhost mocks with external requests blocked. No unexpected console errors or hydration warnings appeared. TypeScript, verification-script syntax and `git diff --check` passed.

## Screenshots

| Viewport | Rent screenshot | Buy, Rent, Resale and Lease |
| --- | --- | --- |
| 320×800 | [After](after-rent-320x800.png) | Pass |
| 360×800 | [After](after-rent-360x800.png) | Pass |
| 390×844 | [Before](before-rent-390x844.png) · [After](after-rent-390x844.png) | Pass |
| 430×932 | [After](after-rent-430x932.png) | Pass |
| 768×1024 | [Before](before-rent-768x1024.png) · [After](after-rent-768x1024.png) | Pass |
| 1024×768 | [Before](before-rent-1024x768.png) · [After](after-rent-1024x768.png) | Pass |
| 1366×768 | [After](after-rent-1366x768.png) | Pass |
| 1440×900 | [Before](before-rent-1440x900.png) · [After](after-rent-1440x900.png) | Pass |
| 1920×1080 | [After](after-rent-1920x1080.png) | Pass |
| 2560×1440 | [After](after-rent-2560x1440.png) | Pass |

Additional tablet captures show [Buy](after-buy-768x1024.png), [Resale](after-resale-768x1024.png) and [Lease](after-lease-768x1024.png). [Full Filters on a 320px phone](after-rent-320x800-all-filters.png)

[Baseline measurements](before.json) · [Patched results](after.json) · [Baseline API request](baseline-api.json) · [Playwright verification](verify.cjs)
