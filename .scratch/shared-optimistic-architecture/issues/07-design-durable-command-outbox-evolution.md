# Design Durable Command-Outbox Evolution

Type: prototype
Status: open
Blocked by: 05, 06

## Question

How can the v1 in-memory pending-command model evolve into a durable browser outbox that survives restarts, restores an optimistic projection, retries stable command IDs, and handles obsolete or rejected commands without introducing event sourcing, a full local replica, or a second write owner alongside read-only sync?
