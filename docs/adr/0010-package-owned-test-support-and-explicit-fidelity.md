---
status: accepted
---

# Package-owned test support and explicit fidelity

- Fixtures, test services and harnesses live under `tests/` in the package that owns the behavior. Export them through `./tests/...` subpaths only when a different package uses them. Production entry points exclude them.
- Fixtures build values. Seeds store starting rows. Harnesses own resource acquisition and cleanup. Each test chooses its actor. Seeding chooses no authority.
- Substitutes allocate state at acquisition. They fail with a clear message for methods that are not configured. Share definitions, not live mutable runtimes.
- Keep real operations, SQL adapters, transactions and transport when the test must prove them. PGlite does not prove native PostgreSQL contention, pooling, or the process lifetime of real Electron.

Rejected: a global test-support package, generic fixture DSLs, and blanket mocks of repositories or transactions. They hide ownership and fidelity.

Server tests run the production execution graph through one runtime layer: `pgliteRuntimeTestLayer`, or `postgresRuntimeTestLayer` for transactions that run at the same time. They choose the actor for each execution with `asMember` or `asUser`. The layer adds no test-only capabilities and uses real storage. Its external ports (mail, encryption) die unless a test provides them. PGlite migrates once for each run in a global setup. It copies the migrated files into a fresh in-memory database for each acquisition. A snapshot restore for each test took 0.6 to 4.6 seconds under load. [Test support](../guides/testing.md) has the current APIs.
