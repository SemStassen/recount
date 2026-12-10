# Screenpipe fork provenance

- Upstream repository: https://github.com/mediar-ai/screenpipe
- MIT-licensed upstream base: 892199f742e46d0c5d9e8c06687b35ca7c2b6547
- First subsequent upstream license-change commit: 81e412ff5315dd7f6e270bed1911fadb2de5dc44

Recount maintains this fork independently from the MIT-licensed upstream base. We may modify, fix, refactor, and extend it, and build those changes directly from Recount's monorepo. Preserve the copyright and permission notices in `LICENSE.md` and applicable third-party notices. The upstream base records provenance; it does not freeze development of this fork.

This fork intentionally excludes upstream's `ee/` directory, which is not covered by the core MIT license. The subsequent upstream commit changed the core repository to the Screenpipe Commercial License. Do not merge, cherry-pick, copy, or otherwise import official Screenpipe code after the MIT boundary, add upstream synchronization, or use newer upstream tags or releases. Any exception to this upstream boundary requires explicit human approval and a licensing review; independently developed changes to this fork do not require that exception.

## Monorepo import

Recount imported this source under `apps/desktop/native/screenpipe/` from its own fork, https://github.com/SemStassen/recount-screenpipe, at snapshot `96ef0e24147fc8895281f0ae3c549b480dbf605e`. Native source changes are now tracked in the Recount monorepo. The snapshot identifies the import baseline, not a limit on independently developed changes. No later official Screenpipe code was imported.

The import preserves the snapshot’s Git blobs, including historical Git LFS pointer files for some models, media, and test fixtures. Those external LFS payloads were not imported. The inherited LFS filters are disabled so a normal checkout does not attempt to download absent objects from Recount’s remote. The collector build and scoped event tests do not require hydrating these pointers; workflows that use those assets must first supply separately reviewed payloads matching their recorded SHA-256 identities.

## Recount recorder scope

Recount removed the inherited Tauri desktop application and its app-specific frontend checks, release automation, and development tooling. Capture, extraction, labelling/enrichment, local storage, and query implementations remain in the native crates. This is an independently developed fork change after the import, not an upstream synchronization.

The Windows audio build now caches the same pinned Microsoft ONNX Runtime 1.22.0 under `target/native-deps/`, independently of any UI application directory. Recount’s collector build stages the runtime DLLs and its license/third-party notices alongside the collector distribution.

## Local-source maintenance

Recount maintains only the local capture and query crates in this fork. The retained crates provide screen capture, OCR, accessibility capture, audio capture and transcription (`screenpipe-audio`), local SQLite persistence, and the local HTTP API.

Recount removed the upstream desktop shell, translated READMEs, GitHub workflows, contributor handbooks, Mintlify documentation site, standalone AI gateway, and npm distribution wrappers. Recount also removed `docker/`, `packages/` (`browser-extension`, `e2e`, `screenpipe-mcp`), `coverage/`, `scripts/`, and upstream `docs/`.

Recount removed ten unused crates: `screenpipe-audio-eval`, `screenpipe-meeting-eval`, `screenpipe-team-memory`, `screenpipe-rfdetr-mlx`, `screenpipe-apple-intelligence`, `screenpipe-sync`, `screenpipe-connect`, `screenpipe-vault`, `screenpipe-secrets`, and `screenpipe-redact`. Recount also removed the matching engine modules, HTTP routes, embedded runtime skills, and CLI subcommands.

Audio model URLs stay pinned to the approved MIT revision `892199f742e46d0c5d9e8c06687b35ca7c2b6547`. Repository helper skills live in `.agents/skills`. Recount’s root CI owns maintained verification.
