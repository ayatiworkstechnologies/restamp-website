# Outstanding backend and crawl dependencies

- **P3-005 Incorrect property media.** Property details still show the photos supplied by the public listing response. This pass used synthetic media for verification. Correcting real listing media requires tracing the backend media associations and data.
- **P2-005 Projects live integration.** The existing frontend uses the public Buy listing contract filtered by `NEW_LAUNCH`. A dedicated project catalogue and validation against actual local records remain outstanding.
## Separate crawl-file record

No `robots.txt`, `sitemap.xml` or matching metadata routes were found in the frontend source. Crawl directives, canonical metadata, and indexing policy were preserved.
