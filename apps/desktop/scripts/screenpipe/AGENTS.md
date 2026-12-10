# Screenpipe build

Desktop builds and stages its [Screenpipe fork](../../native/screenpipe/UPSTREAM.md) from tracked source, within the [licensing boundary](../../../../AGENTS.md#screenpipe-licensing-constraint). The tasks are in the [desktop manifest](../../package.json). Run them as `vp run @recount/desktop#<task>`.

- `native:build:screenpipe:dev` builds the incremental `release-dev` profile for development. `native:build:screenpipe` builds `release` for packaging. Both stage the binary at the same path, so the last build wins. Restart the Recorder to use it. Staging is atomic, so a running engine keeps its old executable.
- `ready:native` (macOS, Xcode with the macOS 26 SDK) runs the Rust check, Swift typecheck and Clippy, the events tests, release builds, lifecycle tests and [HTTP integration](check-integration.ts). None of them start hardware capture or run inference. `vp run ready:all` adds this to `vp run ready`. Full packaging also needs Homebrew `cmake`, `pkg-config` and `ffmpeg`.
- [build.ts](build.ts) runs Cargo from the workspace of the fork, so its pinned toolchain and `.cargo/config.toml` apply. Artifacts stay in `native/screenpipe/target/`. It always runs Cargo. Vite+ task caching is off for native tasks. It builds only for the current host.
- Staging copies the executable to `resources/screenpipe/<platform>/`, and the `LICENSE.md` and `UPSTREAM.md` of the fork to `licenses/`. Distributions must keep them. Cargo decides when to rebuild. `package:macos` always runs this build, and its build manifest records the Git commit and whether `native/screenpipe` had local changes.
- [stage-ffmpeg.ts](stage-ffmpeg.ts) downloads checksum-pinned Apple Silicon FFmpeg/ffprobe static builds once, next to the engine. The engine finds them before `PATH`. They are GPL, not MIT. Their notices go in `licenses/ffmpeg/`.

The fork is outside Bun's workspaces and Recount's formatting and linting, with its own Cargo lockfile. Don't reformat it wholesale in unrelated changes.

## What Recount uses

`screenpipe record` runs [`recording_engine`](../../native/screenpipe/crates/screenpipe-engine/src/recording_engine/mod.rs): the database, capture control, the authenticated HTTP server, 14-day retention, and shutdown on owner loss or signals. It starts with capture stopped and never starts it on its own. The engine builds without default Cargo features and starts no telemetry, meeting detection, or background redaction workers. The screen/UI controller requires `--disable-audio`.

The [client](../../src/main/recorder/screenpipe/client.ts) uses `/capture` status and control, `/health`, bounded `/activity-summary`, and paginated OCR `/search`. Responses come in as `unknown`, and runtime schemas decode them. Request parameters are next to the calls. Recount does not read the Screenpipe database directly.

For CLI maintenance, set `SCREENPIPE_EXECUTABLE` to the staged binary. Set `SCREENPIPE_API_KEY` when starting `screenpipe record` directly or calling an authenticated collector.
