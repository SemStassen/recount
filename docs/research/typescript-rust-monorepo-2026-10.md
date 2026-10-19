# TypeScript and Rust in one monorepo

Evidence checked 2026-10-16. This note investigates how to combine TypeScript applications and Rust components without confusing package ownership, build dependencies, or release artifacts. Recommendations below are proposals, not changes to Recount's accepted architecture. No source migration, build-system replacement, or native integration change was performed.

## Recommendation

Use two native package managers and one orchestration layer: Bun owns JavaScript packages, Cargo owns Rust crates, and the existing `vp run` interface coordinates the tasks that cross that boundary. Treat a monorepo as shared change ownership, not a requirement to flatten both ecosystems into one package graph. Start with explicit cross-language task edges and persistent Cargo compilation artifacts; introduce task-result caching only after its inputs are demonstrably complete.

For Recount, the practical default is to keep Vite+, preserve the current process/HTTP integration, and use a separate Cargo workspace for the maintained Screenpipe fork if its source moves into this repository. A future group of first-party crates can share a Cargo workspace when it actually needs common dependency resolution and configuration. The existing [Screenpipe source-location investigation](screenpipe-source-layout-2026-10.md) owns the evidence about whether and how to import that fork; this note addresses operating a polyglot repository under either source location.

These are engineering recommendations inferred from the tool behavior documented below. There is no primary-source rule that every TS/Rust monorepo needs Nx, Turbo, Bazel, code generation, or a single Cargo workspace.

## Workspace ownership and layout

**Evidence.** Cargo workspaces share a lockfile and output directory, support workspace-wide commands and inherited metadata, and recognize patches and profiles at the workspace root. Virtual workspaces must explicitly select their dependency resolver. Bun discovers JavaScript workspace packages through the root `package.json` and supports `workspace:` dependencies. These are separate dependency-resolution systems. [Cargo workspaces](https://doc.rust-lang.org/cargo/reference/workspaces.html), [Bun workspaces](https://bun.com/docs/pm/workspaces).

**Recommendation.** Organize deployable applications under `apps/`, TS libraries under `packages/`, and Rust source under a clearly owned native directory. One possible future layout is:

```text
package.json                 # Bun workspace ownership
bun.lock
vite.config.ts               # repository task orchestration
apps/desktop/
packages/native-contract/    # only if a shared TS contract package is needed
native/
  recount/                   # optional first-party Cargo workspace
    Cargo.toml
    Cargo.lock
    rust-toolchain.toml
    crates/
  screenpipe/                # optional imported, maintained fork workspace
    Cargo.toml
    Cargo.lock
    rust-toolchain.toml
    .cargo/
    crates/
    UPSTREAM.md
    LICENSE
```

This is illustrative, not a migration plan. A root Cargo workspace with explicit `members` and `exclude` is also reasonable for first-party Rust. Choose one location for that workspace and avoid accidental nesting. Keep an imported fork independent when it needs its own resolver, toolchain, profiles, relative build paths, and provenance. Combine workspaces only when sharing those policies is intentional; a common parent Git repository provides atomic changes without a common Cargo resolver.

Do not add `package.json` to every crate merely to make it visible to a JavaScript task runner. A wrapper package or explicit root task can represent a native executable or generated binding. Cargo remains responsible for ordering the crates below that task. If JavaScript wrappers are necessary, their package dependencies must describe real cross-language consumers.

**Recount observation.** The current [workspace globs](../../package.json) cover `packages/*`, `apps/*`, `tools/*`, and `tools/sketchpad/*`; `native/` would not automatically enroll an imported fork's JavaScript apps. That does not exclude those files from formatters, linters, scanners, or agent instruction discovery. The [source-location note](screenpipe-source-layout-2026-10.md) records those separate discovery and relative-path concerns.

## Make the build graph explicit before caching it

**Evidence.** Vite+ tasks support `command`, `cwd`, `dependsOn`, and nested `cache` configuration. Dependency-based scheduling follows JavaScript manifest relationships; explicit `package#task` edges are available. Automatic data tracking observes file access, but cannot track environment-variable reads and has classification limits. Recount pins Vite+ 1.1.0; the installed package's `docs/config/run.md` and `docs/guide/automatic-data-tracking.md` were checked against these capabilities, rather than assuming every current website feature is installed. [Run configuration](https://www.viteplus.dev/config/run), [automatic data tracking](https://www.viteplus.dev/guide/automatic-data-tracking).

**Recommendation.** Model actual consumption, for example:

```text
contract definition → generated bindings → TS consumer build
Rust source + native dependencies → executable → desktop packaging
TS adapter + actual executable → contract/integration verification
```

Not every TS build needs a native build. A renderer that never loads or packages Rust should not wait for Cargo. Conversely, desktop packaging must not start until the exact native artifact it ships is staged. A Rust source or schema change must reach downstream consumers even if no JavaScript manifest changed. Set explicit task edges for those relationships; do not expect a package manager to infer HTTP calls or code-generation consumers.

Use a stable working directory for native tasks. Cargo discovers `.cargo/config.toml` from the invocation directory and its ancestors; selecting a manifest with `--manifest-path` does not reproduce all configuration discovery of running from the native workspace. [Cargo configuration](https://doc.rust-lang.org/cargo/reference/config.html).

Separate three different caches:

| Cache | Purpose | Recommended first approach |
| --- | --- | --- |
| Package downloads | Avoid downloading Bun and Cargo dependencies again | Restore using relevant lockfiles and platform/tool identity. |
| Cargo compilation artifacts | Reuse dependency compilation and incremental work | Keep a persistent target directory; let Cargo evaluate freshness. |
| Task results / staged binaries | Skip a command and restore its completed outputs | Enable only after defining complete inputs and bounded outputs. |

Cargo supports `CARGO_TARGET_DIR`/`--target-dir`, and documents compiler caching through `sccache`; this is separate from caching an entire task result. [Cargo build cache](https://doc.rust-lang.org/cargo/reference/build-cache.html).

**Recommendation.** Initially run Cargo on each requested native build with persistent compilation storage and disable the outer result cache for that task. This avoids skipping Cargo's own checks while learning the actual native inputs. Measure before adding `sccache` or transferring large compilation directories through CI.

For a cache that skips Cargo altogether, account for source contents including dirty edits, local path dependencies, manifests and lockfile, build scripts and their inputs, generated files, target triple, profile, features, compiler, relevant configuration, linker/SDK/native libraries, and environment variables affecting output. If these cannot be captured reliably, keep the task uncached. A parent Git commit alone misses dirty changes and invalidates on unrelated TS edits. Avoid caching the whole Cargo target tree as the packaged output; stage a small, well-defined artifact directory.

Cargo build scripts must declare external file/environment dependencies using `rerun-if-changed` and `rerun-if-env-changed`, and put generated build output in `OUT_DIR`. An orchestration cache cannot repair undeclared inputs inside a skipped or incorrectly fresh build. [Cargo build scripts](https://doc.rust-lang.org/cargo/reference/build-scripts.html).

**Recount observation.** Root [Vite+ configuration](../../vite.config.ts) enables caching for defined tasks and disables it for package scripts. The current `build-screenpipe` is a [package script](../../apps/desktop/package.json); its reuse comes from the build script's own stamp, not a claimed Vite+ task cache. That stamp contains snapshot/platform/architecture, while compilation uses a disposable checkout. The [build README](../../apps/desktop/scripts/screenpipe/README.md) and [source-location note](screenpipe-source-layout-2026-10.md) describe its scope and why mutable source would need different freshness behavior.

## Lockfiles, toolchains, and reproducibility

**Evidence.** `cargo build --locked` rejects a missing lockfile or a resolution requiring changes. `--frozen` also requires offline operation. Rustup supports checked-in `rust-toolchain.toml` with version, components, and targets, but command-line/environment overrides can take precedence. Bun supports frozen lockfile installation. [Cargo build options](https://doc.rust-lang.org/cargo/commands/cargo-build.html), [rustup overrides](https://rust-lang.github.io/rustup/overrides.html), [Bun installation](https://bun.com/docs/pm/cli/install).

**Recommendation.** Commit one `bun.lock` for the Bun workspace and one `Cargo.lock` per deliberately independent Cargo workspace. Pin the Rust release used for supported builds, the JS runtime/package manager, generators, and native build utilities. Treat minimum supported Rust version as compatibility policy, not an exact compiler pin. Log the actual versions in CI, since local rustup overrides can defeat the file's intended selection.

Frozen dependency resolution is necessary but insufficient for reproducible binaries. Also control the SDK, linker, native libraries, build-time downloads, environment, and packaging/signing steps. Record the source identity, lockfile digest, target, compiler, features/profile, build environment identity, and final checksums with released native artifacts. Call a build reproducible only after comparing outputs under the claimed conditions; signing or timestamps may need separate treatment. Bazel's hermeticity guidance explicitly distinguishes isolated, declared build inputs from dependence on the host environment. [Hermeticity](https://bazel.build/basics/hermeticity).

## Choose the language boundary from runtime needs

| Boundary | Evidence | Recommendation / tradeoff |
| --- | --- | --- |
| Child process plus HTTP or framed messages | OpenAPI is a language-independent description of HTTP interfaces. [OpenAPI](https://spec.openapis.org/oas/v3.2.1.html). | Good default for an independently running collector with its own lifecycle. Specify startup/readiness, cancellation, shutdown, timeouts, authentication, and version compatibility. Measure serialization overhead before replacing the boundary. |
| Native Node-API addon, for example napi-rs | Node-API provides ABI stability across supporting Node versions; external native libraries and other Node interfaces have separate constraints. napi-rs generates a loader/declarations and packages platform-specific binaries. [Node-API](https://nodejs.org/download/release/v24.21.0/docs/api/n-api.html), [napi-rs](https://napi.rs/docs/introduction/getting-started). | Consider for frequent in-process calls or buffer transfer with measured benefit. Verify the actual Node/Electron/Bun host, selected Node-API level, native dependencies, threading, and target matrix. ABI stability is not universal binary portability. |
| WebAssembly plus generated JS | wasm-bindgen has deployment modes for bundlers, direct web use, and Node.js, with associated JS glue and `.wasm` output. [wasm-bindgen deployment](https://wasm-bindgen.github.io/wasm-bindgen/reference/deployment.html). | Consider for portable computation used in browsers or several JS hosts. OS capture/accessibility dependencies still require a host solution; moving files into a monorepo does not make those APIs available to Wasm. |

For all boundaries, keep transport DTOs separate from domain and persistence types. Define integer ranges, large-integer encoding, timestamps/units/zones, optional versus nullable fields, enum encoding, errors, and byte representation explicitly. These are interoperability recommendations, not guarantees supplied by generated declarations.

Use one authoritative contract definition if duplication becomes costly. A language-neutral HTTP schema suits an independently versioned API; a Rust-owned DTO plus `ts-rs` suits a first-party Rust producer. `ts-rs` generates TS declarations and documents supported Serde attributes and exceptions; it does not establish that arbitrary runtime data matches those declarations. Keep runtime validation at trust boundaries, and verify representative serialization/error behavior against the actual producer. [ts-rs source and Serde compatibility](https://github.com/Aleph-Alpha/ts-rs).

If generated files are committed, CI should regenerate them with pinned tools and reject drift. If generated only during builds, explicitly order generation before consumers and make clean-checkout builds work. Avoid editing generated output manually. For Recount's current three-endpoint collector surface, existing handwritten decoders and contract tests remain a proportionate choice; the [build README](../../apps/desktop/scripts/screenpipe/README.md) records that there is no whole-API code-generation workflow.

## CI, packaging, and provenance

**Recommendation.** Keep fast TS checks and native checks independently runnable, with integration/package checks where they meet. Native CI should select supported OS/architecture/ABI and feature combinations explicitly. `--all-targets` means Cargo binary/library/test/example/benchmark targets, not every target triple; `--all-features` does not prove every shipping feature combination works. [Cargo target and feature selection](https://doc.rust-lang.org/cargo/commands/cargo-build.html).

Use the project entry point (`vp run …`) for native check/test/build tasks that invoke Cargo. Limit parallel Cargo invocations competing for one workspace's storage; allocate orchestration and compiler concurrency deliberately. Run target-specific tests on compatible runners; successful cross-compilation alone is not runtime verification. Maintain a clean release path even when local edits use an executable override.

Keep CI dependency/compilation caches disposable and distinguish them from the release artifacts passed between jobs. GitHub explicitly distinguishes caches reused across runs from artifacts produced by a workflow. Cache misses must cost time, not change correctness. Package the executable or addon, required dynamic libraries/resources, generated loader if applicable, notices, and provenance; verify the staged application launches the artifact intended for that target. [GitHub cache/artifact distinction](https://docs.github.com/en/actions/concepts/workflows-and-actions/dependency-caching).

For imported or forked code, retain its original license and attribution, record its source revision and independently developed changes, and audit dependencies according to the actual shipped target/features. A repository's top-level license does not replace dependency notices. Recount's [Screenpipe boundary](../../AGENTS.md#screenpipe-licensing-constraint) remains controlling: the approved MIT core revision is `892199f742e46d0c5d9e8c06687b35ca7c2b6547`, independent fork changes are allowed, later official upstream code is restricted, and `ee/` is excluded from MIT assumptions. Neither monorepo layout nor a new build tool changes that boundary.

## When another orchestrator is warranted

| Tool | Verified capability | Decision trigger |
| --- | --- | --- |
| Existing Vite+ plus Cargo | Explicit commands, working directories, task dependencies, and cache controls are already available in the pinned installation. [Vite+](https://www.viteplus.dev/config/run). | Default here while a small number of explicit native edges remains understandable. |
| Nx | Official docs describe Rust project/task graphs, Cargo path-dependency edges, affected calculation, and caching through its Rust integration. [Nx Rust](https://nx.dev/docs/kb/add-rust-to-nx-workspace), [multiple languages](https://nx.dev/docs/features/multi-language-support). | Evaluate when graph discovery, affected CI, or coordinated releases across many native projects becomes a demonstrated maintenance problem; inspect plugin ownership and version support. |
| Turborepo | Its Rust integration is documented as experimental. Its cache requires declared file outputs to restore artifacts. [Turbo Rust](https://turborepo.dev/docs/guides/tools/rust), [caching](https://turborepo.dev/docs/crafting-your-repository/caching). | Consider when choosing a JS-oriented orchestrator from scratch or solving a measured gap; adding it alongside Vite+ needs a concrete benefit and one clear orchestration owner. |
| Bazel | Hermetic action inputs and remote execution/caching are explicit parts of its model. [Hermeticity](https://bazel.build/basics/hermeticity), [remote execution](https://bazel.build/remote/rbe). | Evaluate when controlled toolchains, hermetic multi-language actions, or remote execution justify migration and rule-maintenance costs. Language count alone is insufficient. |

No timings, cache-hit experiments, cross-platform builds, generator trials, or tool migrations were performed. The unresolved choices are ownership of future first-party Rust, frequency of coupled Screenpipe/TS work, shipping targets, and whether measured build or interop costs justify more infrastructure.
