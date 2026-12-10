# Recount recording engine

Recount maintains this Screenpipe fork for background capture, OCR, audio transcription, and local history. The desktop app (`apps/desktop`) owns the UI and recorder lifecycle.

Read [UPSTREAM.md](UPSTREAM.md) for the MIT import baseline, licensing boundary, and the list of retained and removed components. Preserve [LICENSE.md](LICENSE.md) and applicable third-party notices.

## Build and verify

Use the [native build guide](../../scripts/screenpipe/AGENTS.md) for prerequisites, builds, verification tasks, and artifact staging. The Cargo workspace, lockfile, and pinned toolchain live in this directory. Windows ONNX Runtime assets stay cached under `target/native-deps/` outside tracked source.

Recount’s root CI owns verification, and `apps/desktop` owns distribution. Development guidance lives in Recount’s root instructions, this directory’s [AGENTS.md](AGENTS.md), and `.agents/skills/`.
