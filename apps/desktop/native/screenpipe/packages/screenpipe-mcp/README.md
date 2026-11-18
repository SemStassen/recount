# Local Screenpipe MCP

This package retains stdio and HTTP MCP interfaces to the local recording engine. Use reviewed source from this monorepo; automatic CLI/package downloads have been removed.

Build the collector through the [native guide](../../../../scripts/screenpipe/AGENTS.md). Build this package locally using its manifest; pass the resulting absolute `dist/cli.js` path to the collector:

```sh
"$SCREENPIPE_EXECUTABLE" mcp setup --server "$SCREENPIPE_MCP_ENTRY" --port 3030
```

`SCREENPIPE_EXECUTABLE` names the absolute local collector binary; `SCREENPIPE_MCP_ENTRY` names this package's locally built `dist/cli.js`. Setup only writes `config.json`; it does not download or delete server source. The generated Node config supplies the local collector executable and data directory for token discovery. Explicit `SCREENPIPE_LOCAL_API_KEY` or `SCREENPIPE_API_KEY` still take priority. Credentials can also be resolved through that configured executable or the existing plaintext local store.

Run stdio with `node "$SCREENPIPE_MCP_ENTRY"`; append `--http` for the HTTP transport. See `src/http-server.ts` for supported HTTP options. This does not integrate the MCP bridge into Recount's packaged product or adapt the old notification/focus daemon; those product decisions remain deferred.

Preserve this package's MIT attribution and the parent [provenance boundary](../../UPSTREAM.md).
