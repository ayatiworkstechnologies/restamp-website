# P3-002 4+ BHK filtering

**Status. Fixed and verified locally.**

The Buy, Rent and Resale mega-menu links inserted a raw plus sign into `bhk=4+`. URL decoding read the plus as a space, and the listing parser trimmed that space, leaving exact 4 BHK. The toolbar and Full Filters modal also kept BHK selections only in memory, so a refresh lost them.

The links and filter updates now serialize BHK with `URLSearchParams`. The BHK parser recognizes the space produced by a legacy plus before trimming the token and normalizes the address to `bhk=4%2B`. This normalization is specific to BHK. Other query values and in-memory filters survive BHK-only navigation. Toolbar selections, modal changes and individual BHK removal use the same URL state. The listing request and client-side result checks share the exact and minimum bedroom rules.

The homepage search form has no BHK field. Its existing search-to-listing flow and the homepage mega-menu's BHK shortcuts were both exercised.

## Before and after

| Action | Before | After |
| --- | --- | --- |
| Homepage Buy 4+ shortcut | `/buy?bhk=4+`, selected 4, `bedrooms=4` | `/buy?bhk=4%2B`, selected 4+, `bedrooms_min=4` |
| Legacy Rent URL | `/buy?bhk=4+&purpose=Rent`, selected 4, `bedrooms=4` | `/buy?bhk=4%2B&purpose=Rent`, selected 4+, `bedrooms_min=4` |
| Select 4+ in listing toolbar | `/buy`, `bedrooms_min=4` until refresh | `/buy?bhk=4%2B`, `bedrooms_min=4` after refresh |
| Switch to exact 4 | Exact request when selected, with toolbar selection in memory | `bhk=4`, `bedrooms=4` |
| Clear toolbar or modal BHK | In-memory selection cleared | BHK key removed and both bedroom parameters omitted |

| Selection | Patched query | Patched request | Visible mocked records |
| --- | --- | --- | --- |
| 1 BHK | `bhk=1` | `bedrooms=1` | None in the fixture |
| 2 BHK | `bhk=2` | `bedrooms=2` | None in the fixture |
| 3 BHK | `bhk=3` | `bedrooms=3` | 3 bedrooms |
| 4 BHK | `bhk=4` | `bedrooms=4` | 4 bedrooms |
| 4+ BHK | `bhk=4%2B` | `bedrooms_min=4` | 4, 5 and 6 bedrooms |
| 5+ BHK | `bhk=5` | `bedrooms_min=5` | 5 and 6 bedrooms |

A single selection sends only its exact or minimum parameter. Existing multi-select behavior remains supported. The request uses a lower bound and the frontend narrows that response to the selected groups.

## Verification

- Direct and legacy URLs, refresh, browser Back and Forward, menu shortcuts, toolbar selections, modal switching and clearing passed. A decoded 4+ value round-tripped as a single `%2B`.
- Locality, property type, budget, text search, repeated tracking values and the hash survived BHK-only navigation. Locally selected locality and budget remained applied after a separate BHK change.
- Buy, Rent, Resale and Lease produced the expected mocked requests. The mock returned 3-, 4-, 5- and 6-bedroom records and applied exact and minimum filters independently.
- The shared toolbar retained zero horizontal overflow and all seven pointer targets at 390×844, 768×1024, 1024×768 and 1440×900. The before-and-after requests and screenshots come from isolated Chromium previews with localhost mocks and external traffic blocked.
- Phase 2 spot checks passed for Reva, desktop mega-menu keyboard navigation, the drawer, tablet hero, Projects empty state and listing metadata.
- No unexpected console errors or hydration warnings were recorded. TypeScript, verification-script syntax and `git diff --check` passed.

The checked-in backend already accepts both parameters. Its listing service applies equality for `bedrooms` and a greater-than-or-equal comparison for `bedrooms_min`. This fix requires no backend change. Browser results were verified against the mocked contract. [Buyer route](../../../restamp-backend/app/routers/buyer.py) · [Listing service](../../../restamp-backend/app/services/listings.py)

[Baseline URL and API evidence](before.json) · [Patched browser and API results](after.json) · [Playwright verification](verify.cjs)

[390×844 Rent](after-rent-390x844.png) · [768×1024 Lease](after-lease-768x1024.png) · [1024×768 Resale](after-resale-1024x768.png) · [1440×900 Buy](after-buy-1440x900.png)
