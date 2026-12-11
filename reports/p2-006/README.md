# P2-006 Property listing page titles

**Status. Fixed and verified locally.**

Rent, Resale and Lease share the `/buy` listing route. The route exported static Buy metadata, so a valid non-Buy purpose changed the visible listings and heading while the document title and description still described Buy.

The route now uses Next.js `generateMetadata` and the same purpose parser as the listing controls. The existing case-sensitive behavior is preserved. Missing, empty and unrecognized values select Buy, and repeated parameters use the first value. Chennai matches the listing page's existing location scope. Redirects, search parameters, title-independent filter behavior, canonical tags and indexing policies are unchanged.

The baseline also reproduced a listing hydration warning from the shared scroll-reveal effect marking sections before their Suspense boundary hydrated. Listings now initialize the same effect inside that boundary. The animation rules and timing settings are unchanged.

## Before and after

| Route | Before | After |
| --- | --- | --- |
| `/buy` | Approved Buy title | Buy Properties in Chennai - Verified Homes, Apartments & Villas \| Restamp |
| `/buy?purpose=Buy` | Approved Buy title | Buy Properties in Chennai - Verified Homes, Apartments & Villas \| Restamp |
| `/buy?purpose=Rent` | Approved Buy title | Properties for Rent in Chennai \| Restamp |
| `/buy?purpose=Resale` | Approved Buy title | Resale Properties in Chennai \| Restamp |
| `/buy?purpose=Lease` | Approved Buy title | Properties for Lease in Chennai \| Restamp |

All routes previously used the approved Buy description, “Explore homes, apartments, and residential properties listed across Chennai on Restamp.” Buy keeps that wording.

| Purpose | Patched description |
| --- | --- |
| Rent | Explore homes, apartments, and other properties for rent across Chennai on Restamp. |
| Resale | Explore resale homes, apartments, and other properties across Chennai on Restamp. |
| Lease | Explore offices, commercial spaces, and other properties for lease across Chennai on Restamp. |

## Verification

- The five requested URLs passed direct load and refresh checks. HTML responses had one title and one description for a browser user agent and for Twitterbot. Twitterbot received both in the server-rendered head. Canonical and robots markup matched the baseline.
- Empty, missing, invalid, lower-case and repeated purpose values matched the listing UI's existing fallback and first-value behavior. The Rent, Resale and Lease short routes resolved to the expected metadata, and Rent and Resale preserved the locality query.
- Clicking purpose tabs updated metadata in the same browser document. Browser history restored the Lease and Buy titles and descriptions on Back and Forward. The locality, property type, BHK and text query survived purpose switches and were included in the mocked listing requests.
- The mocked listing card rendered under each purpose. No duplicate DOM title or description tags, hydration errors or unexpected browser console errors appeared in the patched run.
- Reva reachability, the desktop mega-menu, the tablet drawer and homepage hero, and the Projects empty state passed spot checks. The previews ran on localhost with synthetic API fixtures and external browser requests blocked.
- TypeScript, verification script syntax and `git diff --check` passed.

[Baseline metadata](before.json) · [Patched metadata and regressions](after.json) · [Playwright verification](verify.cjs)
