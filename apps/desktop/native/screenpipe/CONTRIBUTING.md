# Working on Recount's recording engine

This independently maintained fork lives inside Recount. Read [UPSTREAM.md](UPSTREAM.md) for provenance and the source import boundary, and preserve [LICENSE.md](LICENSE.md) plus applicable third-party notices.

Use the monorepo's [native build guide](../../scripts/screenpipe/README.md) for prerequisites, local builds, checks, and artifact staging. Recount's [desktop guide](../../README.md) owns product runtime behavior. The former Tauri application and its frontend workflows are not part of this fork.

Keep capture, extraction, enrichment, local storage, and query behavior in the native engine. Desktop surfaces belong to Recount. Retain meaningful native regression tests; see the [core flow map](coverage/README.md) for inherited coverage and its limits.

Use the locally built collector and reviewed local MCP source. Fetching newer official Screenpipe code or running a registry's moving release is outside the approved source boundary.
