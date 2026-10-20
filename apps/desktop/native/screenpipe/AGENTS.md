# Recount Screenpipe fork

This directory is independently maintained native source. Read `UPSTREAM.md` for the MIT import baseline and upstream licensing boundary. Preserve `LICENSE.md` and applicable third-party notices. Recount's root instructions govern our work.

Use `vp run @recount/desktop#native:build:screenpipe:dev` during development and `vp run @recount/desktop#native:build:screenpipe` for full release builds. It invokes locked Cargo compilation in this directory and never starts capture. Native development uses this Cargo workspace, lockfile, toolchain, and `.cargo/config.toml`; keep generated `target/` output untracked. Recount's JavaScript workspace, lint, format, and ast-grep checks exclude this imported source. Read the [build guide](../../scripts/screenpipe/README.md) for native checks, scoped tests, profile staging, and editor prerequisites before changing build or verification behavior.

Native development skills live in `.agents/skills/`. These are repository helpers; `crates/screenpipe-core/assets/skills/` remains the engine-owned source for embedded runtime skills.
