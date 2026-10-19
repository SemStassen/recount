# Screenpipe build and API types

The desktop pipeline exposes these commands:

| Command | Purpose |
| --- | --- |
| `vp run @recount/desktop#build-screenpipe:dev` | Build and stage the local fork with its incremental `release-dev` profile. |
| `vp run @recount/desktop#build-screenpipe` | Build and stage the full `release` profile for packaging. |

Run the development binary build before desktop development and after native changes. Both profiles stage the binary at the same recorder path; the last successful build selects which binary the recorder uses. Staging replaces the executable atomically so an existing recording engine can continue using its old executable. Restart the recorder after rebuilding to use the new binary. Build commands never start capture. The first build of a profile compiles its dependencies; later builds retain that profile’s Cargo artifacts.

## Desktop-owned native tasks

Invoke the tasks below from the monorepo root with `vp run @recount/desktop#<task>`, or from `apps/desktop` with `vp run <task>`.

Run `vp run @recount/desktop#native:check` for the recording engine’s Rust check followed by Swift typechecking. Swift tasks and combined build/check tasks require macOS with Xcode and the macOS 26 SDK. Rust-only tasks work on the host platforms supported by the fork. Recording engine integration checks start a temporary real process with all capture inputs disabled; no task here runs classifier inference.

| Task | Scope |
| --- | --- |
| `native:check:rust` | Locked Cargo check for the recording engine binary and its dependencies |
| `native:lint:rust` | Clippy for the recording engine binary; inherited warnings remain visible |
| `native:test:events` | Existing `screenpipe-events` library and integration tests; does not cover capture hardware |
| `native:test:lifecycle` | Release-profile linker integration, focus-controller, and canceled-screenshot drain tests; never starts hardware capture |
| `native:check:swift` | Typecheck the Swift classifier with the same deployment target as its build |
| `native:build:dev` | Stage the `release-dev` recording engine and build the Swift helper |
| `native:build:release` | Stage the full release recording engine and build the Swift helper |

`vp check` and `vp run ready` retain their JavaScript/TypeScript scope. `vp run @recount/desktop#ready:native` runs native checks, Clippy, the scoped events tests, full release builds, focused lifecycle tests, and recording engine HTTP integration on macOS. The lifecycle tests reuse the release compilation profile and exclude manager tests that can start capture. `vp run ready:all` runs both verification sets. Run native checks explicitly after native changes. Rust checks/tests run from the nested Cargo workspace so its pinned toolchain and platform configuration apply. Use the desktop’s `build-screenpipe:dev` or `build-screenpipe` task directly for a Rust-only build. Rust formatting is supplied by rustfmt in the editor; avoid reformatting the entire imported snapshot as part of unrelated changes.

## Consumed HTTP contract

The [recorder client](../../src/recorder/screenpipe/client.ts) uses authenticated `/capture` status/control, `/health`, bounded `/activity-summary`, and paginated OCR `/search`. The recording engine always starts with capture stopped and serves history until the recorder explicitly enables capture; there is no automatic capture startup mode. The screen/UI controller currently requires `--disable-audio`. Request parameters stay beside those calls. Responses enter as `unknown` and pass through runtime schemas for capture control, visual health, summaries and evidence. The [HTTP contract tests](../../tests/recorder/screenpipe-client.test.ts) exercise authentication, readiness, query parameters, response projection, and pagination failures. The whole-API OpenAPI snapshot and type generator have been removed.

## Recording engine entry point

`screenpipe record` runs [`recording_engine`](../../native/screenpipe/crates/screenpipe-engine/src/recording_engine/mod.rs), which starts only what the recorder uses: the database, capture control, the authenticated HTTP server, retention (14 days by default), and shutdown on owner loss, SIGTERM, or Ctrl-C. Telemetry, cloud sync, pipes and agents, meeting detection, speaker identification, PII workers, and the timeline cache are not started; their flags are still parsed but have no effect. The engine builds with no default Cargo features, so ASR engines and the ONNX PII redactor are not compiled. Other subcommands remain local maintenance tools.

## Files and lifecycle

- `config.ts` owns the MIT provenance/import baseline, local source path, and artifact paths. Historical import identifiers remain provenance only; generation and builds have no snapshot revision gate.
- `build.ts` compiles the tracked source in [`apps/desktop/native/screenpipe`](../../../../apps/desktop/native/screenpipe/UPSTREAM.md) with locked Cargo dependencies. It runs Cargo from that workspace so its toolchain and `.cargo/config.toml` apply, retaining intermediate artifacts in `apps/desktop/native/screenpipe/target/`. Root `clean` preserves this source tree and its Cargo cache, including imported tracked `dist/` assets. It always invokes Cargo; native edits, toolchain changes, and build flags are checked by Cargo rather than skipped using a fixed revision stamp. The pipeline builds for the current host.
- After compilation, it stages the executable in `apps/desktop/resources/screenpipe/<platform>/` and copies `LICENSE.md` and `UPSTREAM.md` into the adjacent `licenses/` directory. Preserve these notices in distributions.
- The `.revision` stamp identifies source bytes (including uncommitted/new files and notices), platform, architecture, and build profile. The release identity is checked during integration and packaging, and written only after staging succeeds. Generated Cargo output is excluded from this digest. It is an informational source identity, not a hermetic-build attestation or permission to skip Cargo. Source changes during compilation fail the build; run it again after editing stops.

On Windows, the audio build downloads pinned ONNX Runtime 1.22.0 using `curl` and Windows PowerShell into `apps/desktop/native/screenpipe/target/native-deps/onnxruntime-win-<x64|arm64>-1.22.0/`. The desktop build stages its DLLs beside `screenpipe.exe` and its `LICENSE`/`ThirdPartyNotices.txt` under the adjacent `licenses/onnxruntime/` directory. Offline or download-disabled compilation can use a prepopulated cache; staging requires the runtime and notices to be present. These are runtime assets, not Tauri dependencies. Native compilation requires Cargo and the platform prerequisites of the pinned Screenpipe source; this pipeline builds for the current host, not cross-compilation.

The fork was imported from Recount snapshot `96ef0e24147fc8895281f0ae3c549b480dbf605e`, based on the final MIT core revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Independently develop native behavior in `apps/desktop/native/screenpipe/` alongside Recount changes. Preserve its [license and provenance](../../../../apps/desktop/native/screenpipe/UPSTREAM.md) and follow the [upstream import boundary](../../../../AGENTS.md#screenpipe-licensing-constraint). No remote Screenpipe checkout or snapshot-pin update is required for local fork development.

`apps/desktop/native/screenpipe/` is outside Bun's workspace globs and excluded from Recount's JavaScript formatting, linting, and ast-grep checks. It retains a separate Cargo workspace and lockfile. The inherited Tauri application and its dedicated tooling have been removed. Native crates and their extraction, labelling/enrichment, storage, and query behavior remain; this cleanup does not narrow recorder functionality.

## Local CLI and MCP maintenance

Set `SCREENPIPE_EXECUTABLE` to the absolute locally staged recording engine path for CLI commands. The recorder also supplies its data directory. Upstream update checks and promotional reminders are retired. Pyannote model URLs are fixed to the approved MIT revision; no moving official Screenpipe source is used for setup.

MCP is retained as local source under `apps/desktop/native/screenpipe/packages/screenpipe-mcp`. Build that package with its manifest, then configure an explicit local entry point:

```sh
"$SCREENPIPE_EXECUTABLE" mcp setup --server /absolute/path/to/recount/apps/desktop/native/screenpipe/packages/screenpipe-mcp/dist/cli.js --port 3030
```

Setup writes `config.json` and supplies this recording engine executable/data directory to the Node launcher. It does not install/update source or purge directories. Use explicit `SCREENPIPE_LOCAL_API_KEY` credentials where appropriate. See the [MCP guide](../../../../apps/desktop/native/screenpipe/packages/screenpipe-mcp/README.md). Calendar integration and the former notification/focus daemon remain separate [follow-ups](../../../../docs/research/screenpipe-desktop-cleanup-2026-10.md).

## Packaging and CI

Desktop owns native builds, staging, packaging, and release preparation. Bun manages TypeScript dependencies, Cargo owns Rust compilation and its persistent cache, and Vite+ orchestrates tasks; Nx is unnecessary for the current package graph. Outer task caching stays disabled (`run.cache.scripts: false`), so native tasks always consult Cargo. Development uses `release-dev`; packaging explicitly rebuilds `release` before including resources.

Local packaging fixes the public backend URL to the repository production API, disables analytics and excludes dotenv files and backend secrets. The bundled renderer uses the existing production web origin through the application HTTPS handler. This prepares a local application, not a production distribution release.

`vp run @recount/desktop#package:macos` builds the application and recorder bundles, release recording engine and Swift helper, stages a checksum-pinned static FFmpeg/ffprobe pair, then creates an ad-hoc-signed Apple Silicon `.app` under `apps/desktop/dist/package/mac-arm64/Recount.app`. Native executables and notices live outside the application archive under `Contents/Resources/`.

`vp run @recount/desktop#stage-ffmpeg` downloads the versioned Apple Silicon FFmpeg/ffprobe 8.0 static builds from [OSXExperts](https://www.osxexperts.net/), the provider already referenced by the engine. The staging script verifies archive and executable SHA-256 hashes, rejects non-system dylib dependencies and nonredistributable build flags, and reuses matching local executables. Both tools sit beside the recording engine in `screenpipe/darwin/`, where the engine discovers them before consulting PATH. The separate GPL license, build configuration, checksums and source/provider references are staged under `screenpipe/licenses/ffmpeg/`. These tools are not covered by the fork's MIT license. First staging needs network access; subsequent staging works offline with the verified binaries and notices present. Homebrew FFmpeg remains usable for development, but the packaged product requires neither Homebrew nor a runtime download. The local ad-hoc signer disables hardened runtime because it has no Developer ID team, and packaging requires a successful `codesign --verify --deep --strict`. This prepares a local/CI app; publishing, Developer ID signing, notarization, and update delivery remain separate release work.

`vp run @recount/desktop#native:check:integration` first verifies that ordinary recording engine startup serves history with capture stopped, without `--disable-vision`. It then runs with all capture inputs disabled to check authenticated health, summary and search through the production response decoders, unauthenticated rejection, repeated stops, and the `--disable-vision` safety guard. Both runs use scoped temporary directories and never enable capture. This verifies process/HTTP compatibility, not live capture or model inference. It is included in `ready:native` and `ready:all`.

`vp run @recount/desktop#smoke:packaged` launches the packaged recorder and dashboard with a fresh temporary profile explicitly seeded with `captureEnabled: false`. It checks native resources/notices and runs a synthetic H.265 encode, ffprobe inspection and JPEG frame extraction using the bundled tools with a minimal system PATH and no HOME. It also checks the real renderer/preload-to-main IPC and recorder HTTP RPC, disabled capture, and recorder survival after dashboard exit. It leaves the user's running product and data untouched. The Playwright harness runs on Node for supported Electron automation; Bun still owns workspace dependencies.

[CI](../../../../.github/workflows/verify.yml) runs JavaScript verification separately from native verification, recording engine integration and packaged-app smoke on [Apple Silicon macOS 26](https://docs.github.com/en/actions/reference/runners/github-hosted-runners). It restores Cargo compilation artifacts, not cached native task results. Packaging uses Electron Builder and verifies Apple Silicon architecture, system-only native library dependencies and the final code signature.
