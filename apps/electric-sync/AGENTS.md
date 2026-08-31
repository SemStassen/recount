# Electric Sync

The proxy serves full snapshots followed by long polling.

Shape definitions are an authorization boundary: the server owns table, columns, and the workspace predicate. Apart from the selected shape name, only Electric protocol parameters may cross from the browser. The browser needs the response headers in `ELECTRIC_RESPONSE_HEADERS` to continue a shape log; credentialed CORS cannot use an expose-headers wildcard.

Keep Electric private to the sync proxy outside local development. A synced table requires both membership in the publication and `REPLICA IDENTITY FULL`.

The Electric-specific database migration is intentionally deferred. Do not add publication membership or replica-identity changes until Electric is ready to be rolled out.
