# Screenpipe build and API types

The desktop pipeline exposes these commands:

| Command | Purpose |
| --- | --- |
| `vp run @recount/desktop#build-screenpipe:dev` | Build and stage the local fork with its incremental `release-dev` profile. |
| `vp run @recount/desktop#build-screenpipe` | Build and stage the full `release` profile for packaging and API refresh. |
| `vp run @recount/desktop#refresh-screenpipe-api` | Build, start a temporary Screenpipe process, capture OpenAPI, then generate TypeScript. |
| `vp run @recount/desktop#generate-screenpipe-types` | Generate TypeScript from the checked-in OpenAPI snapshot. No Rust build or Screenpipe process is needed. |

Run the development binary build before desktop development and after native changes. Both profiles stage the binary at the same recorder path; the last successful build selects which binary the recorder uses. Staging replaces the executable atomically so an existing collector can continue using its old executable. Restart the recorder after rebuilding to use the new binary. Build commands never start capture. The first build of a profile compiles its dependencies; later builds retain that profile’s Cargo artifacts. API refresh is an explicit maintenance step after HTTP contract changes, using the desktop-owned capture and type generation scripts.

## Desktop-owned native tasks

Invoke the tasks below from the monorepo root with `vp run @recount/desktop#<task>`, or from `apps/desktop` with `vp run <task>`.

Run `vp run @recount/desktop#native:check` for the collector’s Rust check followed by Swift typechecking. Swift tasks and combined build/check tasks require macOS with Xcode and the macOS 26 SDK. Rust-only tasks work on the host platforms supported by the fork. Collector integration checks start a temporary real process with all capture inputs disabled; no task here runs classifier inference.

| Task | Scope |
| --- | --- |
| `native:check:rust` | Locked Cargo check for the collector binary and its dependencies |
| `native:lint:rust` | Clippy for the collector binary; inherited warnings remain visible |
| `native:test:events` | Existing `screenpipe-events` library and integration tests; does not cover capture hardware |
| `native:check:swift` | Typecheck the Swift classifier with the same deployment target as its build |
| `native:build:dev` | Stage the `release-dev` collector and build the Swift helper |
| `native:build:release` | Stage the full release collector and build the Swift helper |

`vp check` and `vp run ready` retain their JavaScript/TypeScript scope. `vp run @recount/desktop#ready:native` runs native checks, Clippy, the scoped events tests, and full release builds on macOS. `vp run ready:all` runs both verification sets. Run native checks explicitly after native changes. Rust checks/tests run from the nested Cargo workspace so its pinned toolchain and platform configuration apply. Use the desktop’s `build-screenpipe:dev` or `build-screenpipe` task directly for a Rust-only build. Rust formatting is supplied by rustfmt in the editor; avoid reformatting the entire imported snapshot as part of unrelated changes.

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

- `config.ts` owns the MIT provenance/import baseline, local source path, and artifact paths. Historical import identifiers remain provenance only; generation and builds have no snapshot revision gate.
- `build.ts` compiles the tracked source in [`apps/desktop/native/screenpipe`](../../../../apps/desktop/native/screenpipe/UPSTREAM.md) with locked Cargo dependencies. It runs Cargo from that workspace so its toolchain and `.cargo/config.toml` apply, retaining intermediate artifacts in `apps/desktop/native/screenpipe/target/`. Root `clean` preserves this source tree and its Cargo cache, including imported tracked `dist/` assets. It always invokes Cargo; native edits, toolchain changes, and build flags are checked by Cargo rather than skipped using a fixed revision stamp. The pipeline builds for the current host.
- After compilation, it stages the executable in `apps/desktop/resources/screenpipe/<platform>/` and copies `LICENSE.md` and `UPSTREAM.md` into the adjacent `licenses/` directory. Preserve these notices in distributions.
- The `.revision` stamp identifies source bytes (including uncommitted/new files and notices), platform, architecture, and build profile. The release identity is checked before explicit API capture and written only after staging succeeds. Generated Cargo output is excluded from this digest. It is an informational source identity, not a hermetic-build attestation or permission to skip Cargo. Source changes during compilation fail the build; run it again after editing stops.
- `capture-openapi.ts` uses temporary data and authentication, fetches `/openapi.json`, and stops the process. Vision, audio, keyboard and clipboard capture are disabled. The pinned CLI can still request accessibility permissions for its UI recorder.
- Fresh API captures record the binary’s source identity and MIT upstream boundary; the existing checked-in contract retains its historical import provenance.
- `generate-types.ts` verifies the import baseline and gives route aliases unique `method /path` operation IDs before generating types.
- `../../src/recorder/screenpipe/generated/openapi.json` and `../../src/recorder/screenpipe/generated/api.gen.ts` are checked in. Refresh them through the commands above; do not edit them by hand.

Desktop pins TypeScript 5 as a development dependency for the generator's compiler API; the repository root keeps TypeScript 7. Ordinary desktop builds consume the checked-in types. On Windows, the audio build downloads pinned ONNX Runtime 1.22.0 using `curl` and Windows PowerShell into `apps/desktop/native/screenpipe/target/native-deps/onnxruntime-win-<x64|arm64>-1.22.0/`. The desktop build stages its DLLs beside `screenpipe.exe` and its `LICENSE`/`ThirdPartyNotices.txt` under the adjacent `licenses/onnxruntime/` directory. Offline or download-disabled compilation can use a prepopulated cache; staging requires the runtime and notices to be present. These are runtime assets, not Tauri dependencies. Native compilation requires Cargo and the platform prerequisites of the pinned Screenpipe source; this pipeline builds for the current host, not cross-compilation.

The fork was imported from Recount snapshot `96ef0e24147fc8895281f0ae3c549b480dbf605e`, based on the final MIT core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Independently develop native behavior in `apps/desktop/native/screenpipe/` alongside Recount changes. Preserve its [license and provenance](../../../../apps/desktop/native/screenpipe/UPSTREAM.md) and follow the [upstream import boundary](../../../../AGENTS.md#screenpipe-licensing-constraint). No remote Screenpipe checkout or snapshot-pin update is required for local fork development.

`apps/desktop/native/screenpipe/` is outside Bun's workspace globs and excluded from Recount's JavaScript formatting, linting, and ast-grep checks. It retains a separate Cargo workspace and lockfile. The inherited Tauri application and its dedicated tooling have been removed. Native crates and their extraction, labelling/enrichment, storage, and query behavior remain; this cleanup does not narrow recorder functionality.

## Deferred simplification to review

Consider removing the whole-API OpenAPI capture/type-generation pipeline. The current client uses generated types for three endpoint-name checks and one search-query annotation; a test also types its summary fixture from the snapshot. Small request objects and the existing handwritten response decoders may be sufficient for the pinned binary.

This is a proposal, not an approved deletion. Review the loss of compile-time upstream contract checks before removing `capture-openapi.ts`, `generate-types.ts`, generated artifacts, API-generation commands, and `openapi-typescript`. The summary query schema in `src/recorder/screenpipe/schema.ts` is currently used only as a type and could be retired at the same time. Keep the local native build, licensing checks, source identity, and provenance.

## Local CLI and MCP maintenance

Set `SCREENPIPE_EXECUTABLE` to the absolute locally staged collector path for CLI commands. Recorder and pipe subprocesses receive that local path; the recorder also supplies its data directory. Upstream update checks and promotional reminders are retired. Pyannote model URLs are fixed to the approved MIT revision; no moving official Screenpipe source is used for setup.

MCP is retained as local source under `apps/desktop/native/screenpipe/packages/screenpipe-mcp`. Build that package with its manifest, then configure an explicit local entry point:

```sh
"$SCREENPIPE_EXECUTABLE" mcp setup --server /absolute/path/to/recount/apps/desktop/native/screenpipe/packages/screenpipe-mcp/dist/cli.js --port 3030
```

Setup writes `config.json` and supplies this collector executable/data directory to the Node launcher. It does not install/update source or purge directories. Use explicit `SCREENPIPE_LOCAL_API_KEY` credentials where appropriate. See the [MCP guide](../../../../apps/desktop/native/screenpipe/packages/screenpipe-mcp/README.md). Calendar integration and the former notification/focus daemon remain separate [follow-ups](../../../../docs/research/screenpipe-desktop-cleanup-2026-10.md).

## Packaging and CI

Desktop owns native builds, staging, packaging, and release preparation. Bun manages TypeScript dependencies, Cargo owns Rust compilation and its persistent cache, and Vite+ orchestrates tasks; Nx is unnecessary for the current package graph. Outer task caching stays disabled (`run.cache.scripts: false`), so native tasks always consult Cargo. Development uses `release-dev`; packaging explicitly rebuilds `release` before including resources.

Packaging first validates the required `VITE_BACKEND_URL` and `VITE_POSTHOG_HOST` from `.env.production` or the invoking environment; see [environment setup](../../../../docs/guides/development.md). CI uses loopback test URLs with no analytics key, which are not production release endpoints.

`vp run @recount/desktop#package:macos` builds the application and recorder bundles, release collector and Swift helper, stages a checksum-pinned static FFmpeg/ffprobe pair, then creates an ad-hoc-signed Apple Silicon `.app` under `apps/desktop/dist/package/`. Native executables and notices live outside the application archive under `Contents/Resources/`.

`vp run @recount/desktop#stage-ffmpeg` downloads the versioned Apple Silicon FFmpeg/ffprobe 8.0 static builds from [OSXExperts](https://www.osxexperts.net/), the provider already referenced by the engine. The staging script verifies archive and executable SHA-256 hashes, rejects non-system dylib dependencies and nonredistributable build flags, and reuses matching local executables. Both tools sit beside the collector in `screenpipe/darwin/`, where the engine discovers them before consulting PATH. The separate GPL license, build configuration, checksums and source/provider references are staged under `screenpipe/licenses/ffmpeg/`. These tools are not covered by the fork's MIT license. First staging needs network access; subsequent staging works offline with the verified binaries and notices present. Homebrew FFmpeg remains usable for development, but the packaged product requires neither Homebrew nor a runtime download. The local/CI ad-hoc signer disables hardened runtime because it has no Developer ID team, and packaging requires a successful `codesign --verify --deep --strict`. This prepares a local/CI app; publishing, Developer ID signing, notarization, and update delivery remain separate release work.

`vp run @recount/desktop#native:check:integration` runs the real collector with vision, audio, keyboard, clipboard and meeting capture disabled in a scoped temporary directory. It exercises authenticated health, summary and search through the production response decoders and rejects unauthenticated search. This verifies process/HTTP compatibility, not live capture or model inference. It is included in `ready:native` and `ready:all`.

`vp run @recount/desktop#smoke:packaged` launches the packaged recorder and dashboard with a fresh temporary profile explicitly seeded with `captureEnabled: false`. It checks native resources/notices and runs a synthetic H.265 encode, ffprobe inspection and JPEG frame extraction using the bundled tools with a minimal system PATH and no HOME. It also checks the real renderer/preload-to-main IPC and recorder HTTP RPC, disabled capture, and recorder survival after dashboard exit. It leaves the user's running product and data untouched. The Playwright harness runs on Node for supported Electron automation; Bun still owns workspace dependencies.

[CI](../../../../.github/workflows/verify.yml) runs JavaScript verification separately from native verification, collector integration and packaged-app smoke on [Apple Silicon macOS 26](https://docs.github.com/en/actions/reference/runners/github-hosted-runners). It restores Cargo compilation artifacts, not cached native task results. Packaging uses [Electron Packager](https://packages.electronjs.org/packager/v20.0.3/interfaces/Options.html).
