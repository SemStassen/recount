---
status: superseded by 0008
---

# Command Facades own atomic workflow scope

Command Facades use the environment-agnostic `Transaction` port to declare which repository reads, decisions, and writes must succeed or fail together. Runtime adapters implement the transaction's atomicity and rollback guarantees; `Database` remains a database-query adapter. This keeps command workflows executable outside a specific database runtime without implying that every runtime provides SQL isolation or locking.
