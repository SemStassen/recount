---
status: accepted
---

# Package-owned test support and explicit fidelity

Keep test support with the package that owns the behavior. Export support subpaths only for real cross-package callers, never through production entry points. Tests choose their actor. Seeds store data without granting authority. Substitutes allocate state per acquisition and fail clearly for unconfigured methods.

We rejected a global test-support package, generic fixture DSLs and blanket repository or transaction mocks. They hide ownership, authority and the behavior that a test actually proves.

Keep real Operations, SQL adapters, transactions and transport when they are the subject. Use the production execution graph with external ports substituted explicitly. PGlite cannot prove PostgreSQL contention, pooling or Electron process lifetime.

Migrate PGlite once per run and copy its files into fresh storage per acquisition. A snapshot restore per test took 0.6 to 4.6 seconds under load. The [testing guide](../guides/testing.md) owns fixture, seed, harness and runner procedures.
