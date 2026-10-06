# Screenpipe build and API types

The pipeline has three explicit commands:

| Command | Purpose |
| --- | --- |
| `vp run @recount/desktop#build-screenpipe` | Build or reuse the pinned native binary. No Screenpipe process is started. |
| `vp run @recount/desktop#refresh-screenpipe-api` | Build, start a temporary Screenpipe process, capture OpenAPI, then generate TypeScript. |
| `vp run @recount/desktop#generate-screenpipe-types` | Generate TypeScript from the checked-in OpenAPI snapshot. No Rust build or Screenpipe process is needed. |

Desktop development runs the binary build automatically. API refresh is an explicit maintenance step, as in the pinned upstream's `scripts/update-openapi.sh`.

## Use the types

The generated types live beside the recorder's Screenpipe adapter. From `apps/desktop/src/recorder/screenpipe/client.ts`, use:

```ts
import type { components, paths } from "./generated/api.gen.ts";

type SearchQuery = paths["/search"]["get"]["parameters"]["query"];
type SearchResponse =
  paths["/search"]["get"]["responses"][200]["content"]["application/json"];
type ContentType = components["schemas"]["ContentType"];
```

The desktop Screenpipe client uses the generated query type. Responses still enter as `unknown` and pass through Effect schemas; generated types do not validate runtime data.

## Files and lifecycle

- `config.ts` owns the approved revisions and artifact paths.
- `build.ts` checks out the immutable snapshot and builds with locked Cargo dependencies. It stages the executable in `apps/desktop/resources/screenpipe/<platform>/` and writes a revision/platform/architecture stamp only after copying succeeds. Missing or mismatched stamps trigger a rebuild, including the first run after upgrading from the old cache. Delete the stamp to force a rebuild. The stamp is a local cache key, not a cryptographic attestation.
- `capture-openapi.ts` uses temporary data and authentication, fetches `/openapi.json`, and stops the process. Vision, audio, keyboard and clipboard capture are disabled. The pinned CLI can still request accessibility permissions for its UI recorder.
- `generate-types.ts` verifies the snapshot revision and gives route aliases unique `method /path` operation IDs before generating types.
- `../../src/recorder/screenpipe/generated/openapi.json` and `../../src/recorder/screenpipe/generated/api.gen.ts` are checked in. Refresh them through the commands above; do not edit them by hand.

Desktop pins TypeScript 5 as a development dependency for the generator's compiler API; the repository root keeps TypeScript 7. Ordinary desktop builds consume the checked-in types. Native compilation requires Cargo and the platform prerequisites of the pinned Screenpipe source; this pipeline builds for the current host, not cross-compilation or installer packaging.

Upstream remains pinned to the final MIT core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`, snapshot `96ef0e24147fc8895281f0ae3c549b480dbf605e`. Do not update beyond the approved MIT revision.

## Deferred simplification to review

Consider removing the whole-API OpenAPI capture/type-generation pipeline. The current client uses generated types for three endpoint-name checks and one search-query annotation; a test also types its summary fixture from the snapshot. Small request objects and the existing handwritten response decoders may be sufficient for the pinned binary.

This is a proposal, not an approved deletion. Review the loss of compile-time upstream contract checks before removing `capture-openapi.ts`, `generate-types.ts`, generated artifacts, API-generation commands, and `openapi-typescript`. The summary query schema in `src/recorder/screenpipe/schema.ts` is currently used only as a type and could be retired at the same time. Keep the pinned binary build, immutable revisions, licensing checks, and build stamp.
