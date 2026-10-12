# Shared kernel

`@recount/kernel` owns IDs, primitives, actor facts, and the generic Transaction port and authorization errors. It is the inward dependency shared by capability modules and protocol; capability-specific business rules belong in [modules](../modules/README.md).

Start with [the public entry point](src/index.ts), [primitives](src/primitives.ts), and [Transaction](src/transaction.ts). Actor values represent trusted facts established by a runtime, not authority accepted from a command payload. A generic port describes the needed contract; runtimes supply concrete behavior.

Keep additions browser-safe and independent of database, HTTP, Electron, and provider implementations. Read [the architecture guide](../../docs/module-and-runtime-architecture.md) before changing shared ownership.

Run `vp run @recount/kernel#test`; [primitive tests](src/primitives.test.ts) are colocated because they exercise one file. Full verification is `vp run ready`.
