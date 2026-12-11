# P2-005 New Projects page

**Status. Frontend fixed and verified locally with mocked API responses.**

The `/projects` route rendered static developer-facing migration copy. It had no listing request, visitor-facing states or route-specific metadata. The homepage's Recommended Projects component is an unfiltered property carousel, so it did not provide a dedicated New Projects interface to reuse.

The updated page keeps the shared header and footer and uses Restamp's existing container, typography, colours and property-card styling. The responsive cards show the listing's title, location, price and photo when supplied. Cards link to the existing property detail route. Missing and invalid photos show a text fallback. The page handles loading, an empty result, and a failed request with retry. The empty state links to `/buy` through **Explore Properties**. The route metadata is **New Projects | Restamp**.

## API availability and dependency

The backend source registers public `GET /buyer/listings` with deal, construction status, locality and pagination parameters. Its listing service limits buyer visibility to verified, available records. The frontend reuses that API with `deal=BUY` and `construction_status=NEW_LAUNCH` and passes through the locality from existing location links. The standard listing mapper is reused for display. [Buyer route source](../../../restamp-backend/app/routers/buyer.py) · [Listing service source](../../../restamp-backend/app/services/listings.py)

The checked-in backend has no dedicated project catalogue or project-level records endpoint. A dedicated catalogue would require a backend contract for project identity, grouping, media and project-specific fields. The current page displays new-launch property listings under the supported contract.

The documented service at `127.0.0.1:8000` refused the connection during the local OpenAPI check. API compatibility was checked against source and browser behavior was tested with mocks. Live backend and database integration were not exercised. Synthetic records appear only in the test fixture. The isolated preview used a local Arial fallback for Manrope.

## Local Chromium results

- Both empty and populated states passed at all ten viewports with matching viewport and document widths. The header, footer and metadata rendered correctly, and no migration copy remained.
- The delayed loading response, empty response, HTTP 503 error and successful keyboard retry passed at 390×844 and 1440×900. The expected fixture 503s were separated from unexpected console errors.
- Mocked listing values and detail destinations matched the response. Photos loaded in the populated view, and absent and invalid photos used the text fallback. Locality and pagination preserved the URL and API parameters.
- The empty-state CTA navigated to `/buy` at 390×844. Reva launcher bounds matched the baseline at every tested viewport. The mobile drawer, tablet homepage hero and Search, and desktop mega-menus passed regression checks.
- TypeScript, verification-script syntax and `git diff --check` passed.

| Viewport | Baseline placeholder | Empty response | Populated mock response |
| --- | --- | --- | --- |
| 320×800 | [Before](before-320x800.png) | [Pass](after-320x800-empty.png) | [Pass](after-320x800-populated-mock.png) |
| 360×800 | [Before](before-360x800.png) | [Pass](after-360x800-empty.png) | [Pass](after-360x800-populated-mock.png) |
| 390×844 | [Before](before-390x844.png) | [Pass](after-390x844-empty.png) | [Pass](after-390x844-populated-mock.png) |
| 430×932 | [Before](before-430x932.png) | [Pass](after-430x932-empty.png) | [Pass](after-430x932-populated-mock.png) |
| 768×1024 | [Before](before-768x1024.png) | [Pass](after-768x1024-empty.png) | [Pass](after-768x1024-populated-mock.png) |
| 1024×768 | [Before](before-1024x768.png) | [Pass](after-1024x768-empty.png) | [Pass](after-1024x768-populated-mock.png) |
| 1366×768 | [Before](before-1366x768.png) | [Pass](after-1366x768-empty.png) | [Pass](after-1366x768-populated-mock.png) |
| 1440×900 | [Before](before-1440x900.png) | [Pass](after-1440x900-empty.png) | [Pass](after-1440x900-populated-mock.png) |
| 1920×1080 | [Before](before-1920x1080.png) | [Pass](after-1920x1080-empty.png) | [Pass](after-1920x1080-populated-mock.png) |
| 2560×1440 | [Before](before-2560x1440.png) | [Pass](after-2560x1440-empty.png) | [Pass](after-2560x1440-populated-mock.png) |

[Mobile loading](after-390x844-loading.png) · [Mobile error](after-390x844-error.png) · [Desktop loading](after-1440x900-loading.png) · [Desktop error](after-1440x900-error.png) · [Baseline data](before.json) · [Patched results](after.json) · [Playwright verification](verify.cjs)
