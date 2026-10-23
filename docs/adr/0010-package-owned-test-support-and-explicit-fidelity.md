---
status: accepted
---

# Package-owned test support and explicit fidelity

- Fixtures, test services and harnesses live with the package that owns the behavior, under `tests/`, exported through `./tests/...` subpaths only for real cross-package consumers. Production entry points exclude them.
- Fixtures build values, seeds store starting rows, harnesses own resource acquisition and cleanup. Each test chooses its actor; seeding chooses no authority.
- Substitutes allocate state at acquisition and fail descriptively for unconfigured methods. Share definitions, never live mutable runtimes.
- Keep real operations, SQL adapters, transactions and transport when those are the guarantee under test. PGlite does not prove native PostgreSQL contention, pooling, or real Electron process lifetime.

Rejected: a global test-support package, generic fixture DSLs, and blanket repository or transaction mocks; they hide ownership and fidelity.

Server tests run the production execution graph through one runtime layer (`RuntimeTestLayer`), choosing the actor per execution with `asMember` or `asUser`. It adds no test-only capabilities, uses real storage, and its external ports (mail, encryption) die unless a test provides them. PGlite migrates once per run in a global setup and copies the migrated files into a fresh in-memory database per acquisition, because restoring a snapshot per test cost 0.6 to 4.6 seconds under load. [Test support](../guides/testing.md) has the current APIs.
