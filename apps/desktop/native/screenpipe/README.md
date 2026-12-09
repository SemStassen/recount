# Recount recording engine

Recount independently maintains this Screenpipe fork for background capture, extraction, labelling/enrichment, and local history. The interactive application and recorder lifecycle are owned by `apps/desktop` in the parent monorepo. The inherited Tauri application and its dedicated tooling have been removed.

Read [UPSTREAM.md](UPSTREAM.md) for the MIT import baseline, permitted independent development, historical LFS assets, and subsequent Recount changes. Preserve [LICENSE.md](LICENSE.md) and applicable third-party notices.

## Build and verify

Use the parent monorepo’s [native build guide](../../scripts/screenpipe/AGENTS.md) for prerequisites, development/release builds, verification tasks, and artifact staging. The Cargo workspace, lockfile, and pinned toolchain remain here. Windows ONNX Runtime assets are cached under `target/native-deps/`; generated files stay outside tracked source.

The native crates retain screen and accessibility capture, OCR, audio capture and transcription, local persistence, and query implementations. Upstream cloud sync, pipes, agents, connectors, vault, secrets, Apple Intelligence, MLX/ONNX redaction, evaluation harnesses, Docker files, packages (`browser-extension`, `e2e`, `screenpipe-mcp`), coverage reports, legacy verification scripts, and upstream docs have been removed.

Recount’s root CI owns verification and its desktop product owns distribution. Development skills live in `.agents/skills`.

Upstream contributor policies, product vision/design guides, `CLAUDE.md`, the old desktop regression checklist, standalone hooks and devcontainer scaffolding are removed. Recount’s root instructions, this directory’s `AGENTS.md`, and the desktop build guide own development guidance.
