# Recount recording engine

Recount independently maintains this Screenpipe fork for background capture, extraction, labelling/enrichment, and local history. The interactive application and recorder lifecycle are owned by `apps/desktop` in the parent monorepo. The inherited Tauri application and its dedicated tooling have been removed.

Read [UPSTREAM.md](UPSTREAM.md) for the MIT import baseline, permitted independent development, historical LFS assets, and subsequent Recount changes. Preserve [LICENSE.md](LICENSE.md) and applicable third-party notices.

## Build and verify

Use the parent monorepo’s [native build guide](../../scripts/screenpipe/AGENTS.md) for prerequisites, development/release builds, verification tasks, and artifact staging. The Cargo workspace, lockfile, and pinned toolchain remain here. Windows ONNX Runtime assets are cached under `target/native-deps/`; generated files stay outside tracked source.

The native crates retain screen/accessibility capture, OCR, audio/transcription, extraction and enrichment, local persistence, redaction, and query implementations. This cleanup removes the upstream desktop shell without changing those implementations or selecting a smaller feature set.

The upstream translations, repository workflows, issue/PR templates and PR media have been removed. Recount’s root CI owns verification and its desktop product owns distribution. Retained hardware/manual fixtures live under `scripts/legacy-verification`; they are historical references, not CI entry points. Development skills live in `.agents/skills`; the engine’s embedded skills remain under `crates/screenpipe-core/assets/skills`.

Upstream contributor policies, product vision/design guides, `CLAUDE.md`, the old desktop regression checklist, standalone hooks and devcontainer scaffolding are removed. Recount’s root instructions, this directory’s `AGENTS.md`, and the desktop build guide own development guidance.
