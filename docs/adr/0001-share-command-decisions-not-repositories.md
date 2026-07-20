---
status: superseded by ADR-0002
---

# Share command decisions, not repositories

Recount shares deterministic command decisions and domain schemas between client and server, while keeping repositories, transactions, authorization, synchronization, and side effects in runtime-specific imperative shells. This Functional Core / Imperative Shell design was chosen over a shared repository-backed application service because client prediction and authoritative server execution have materially different guarantees; repositories remain internal runtime seams rather than the client/server reuse seam.
