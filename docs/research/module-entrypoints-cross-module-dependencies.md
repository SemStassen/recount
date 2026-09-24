# Module Entry Points and Cross-Module Dependencies

## Question

How do established modular applications expose a capability to other capabilities and to runtime composition without turning every dependency into an escape hatch? What does that imply for Recount's `index.ts` and `composition.ts` split?

Researched September 24, 2026 against first-party documentation and this worktree. This is a design note; no production code was changed.

## Recount Today

`@recount/modules` exports `client`, `project`, and `time-tracking`, each with `index.ts` and `composition.ts` package subpaths. Client exports the **same** `ClientRepository` service token through both entry points: Project uses it to check assignment, while runtime-server provides its implementation. Runtime-server uses composition exports for row schemas and command-handler Layers. Project currently imports Client's public entry point internally. [Package exports](../../packages/modules/package.json), [Client entry points](../../packages/modules/src/client/index.ts), [Client composition](../../packages/modules/src/client/composition.ts), [Project handler](../../packages/modules/src/project/command-handlers.ts), [workspace Layer](../../packages/runtime-server/src/workspace-execution-layer.ts).

The intended future split shares command behavior between server and client runtimes while each runtime supplies its own adapters. Recount's current architecture explicitly keeps the client runtime deferred and places command-side repository ports in modules. [Architecture guide](../module-and-runtime-architecture.md), [ADR-0003](../adr/0003-defer-optimistic-runtime-preserve-command-seam.md).

## What Other Systems Actually Do

| System | Documented boundary and composition pattern | Implication for Recount |
| --- | --- | --- |
| **Effect** | A service key identifies a dependency; a `Layer` constructs its implementation and may itself require other services. Layers compose to satisfy those requirements. Effect even documents a static `.layer` field on a service class as a convention, so a service and its Layer being reachable from one export is not inherently a misuse of Effect. [Services](https://effect.website/docs/v4/requirements-management/services/), [Layers](https://effect.website/docs/v4/requirements-management/layers/) | `ClientRepository` is a contract Project can require and a runtime can provide. Its use in both places does not require two repository abstractions. The runtime root remains responsible for providing the graph. |
| **NestJS** | Providers are private to a module unless explicitly exported; an importing module can inject the exporting module's public providers. The root module builds the application graph. A module's `exports` are the selected public interface, not necessarily a list of implementation-free types. [Modules](https://docs.nestjs.com/modules) | Cross-capability use of a Client lookup contract is normal if Client deliberately exports it. The important choice is whether to expose the whole repository or a narrower lookup contract when its consumers multiply. |
| **Spring Modulith** | A module's root package is its default API. It can expose another **named interface**, such as an SPI, and restrict another module to that interface (`order::spi`). Its verification rejects cycles, access to internal packages, and violations of declared dependencies. [Fundamentals](https://docs.spring.io/spring-modulith/reference/fundamentals.html), [verification](https://docs.spring.io/spring-modulith/reference/1.3/verification.html) | A second entry point for composition is an established shape, but it becomes meaningful as a boundary only when import rules say which consumers may use it. Project could be allowed Client's public contract while runtime-server may use Client's composition surface. |
| **Nx** | Libraries commonly expose a root `index.ts` as their public API; its module-boundary rule rejects cross-project imports into non-exported files and can enforce dependency directions with tags. Nx's official docs also note that the right library granularity and layout can evolve. [Code ownership](https://nx.dev/docs/kb/code-ownership), [module boundaries](https://nx.dev/docs/features/enforce-module-boundaries), [folder structure](https://nx.dev/docs/kb/folder-structure) | Curated barrels help navigation; automated import constraints make the distinction durable. Recount's three capabilities live inside one npm package, so package-level rules alone cannot police imports **between** them. |

Node's package `exports` allows named subpaths and blocks other _package-specifier_ subpaths. Node explicitly says this is not strong encapsulation against direct filesystem paths. In Recount, the `#/*` alias and relative source paths likewise remain available inside `@recount/modules`. [Node package exports](https://nodejs.org/api/packages.html#package-entry-points).

## Recommendation for Recount

Keep the two entry points for now, with a precise meaning:

- `client/index.ts`: contracts that a **consumer** of Client may use, including `ClientRepository` while Project needs that port.
- `client/composition.ts`: what a **runtime** needs to implement and assemble Client: repository token, row schema, handler Layer. Re-exporting the same token here is harmless; both paths resolve to the same service identity.
- Inside a capability, use direct relative imports. Across capabilities, import the other capability's public path. Runtime adapters and the composition root may import `/composition`.

This is an **inference** from the patterns above, not a framework requirement. The split presently helps readers see the intended audience and limits package consumers to declared subpaths. It does not hide `ClientCommandHandlers.layer` from a consumer that already has the class, and it does not enforce cross-capability imports inside one package. If that distinction matters, add a focused import rule in `vp check`; avoid restructuring the Effect services merely to make the barrels look disjoint.

`ClientRepository` being exported twice is not evidence that the split has failed. Watch its **consumer surface** instead: Project currently uses `findById` to establish that a selected client exists and is active in the workspace. If more capabilities start depending on Client's writes or Client-specific persistence behavior, define a narrower read contract owned by Client and implemented by each runtime. Do that when an actual dependency appears, rather than adding a forwarding `getClient` Command. A read for another workflow is not itself caller intent under Recount's Command rule. [Architecture guide](../module-and-runtime-architecture.md#commands), [ADR-0004](../adr/0004-command-applicability-and-schema-construction-vocabulary.md).

There is one important runtime condition: if Project's shared handler requires `ClientRepository`, a future client runtime must supply a Client repository adapter with equivalent lookup and workspace semantics. The entry-point split does not settle those semantics, transaction behavior, or synchronization. [ADR-0003](../adr/0003-defer-optimistic-runtime-preserve-command-seam.md), [ADR-0005](../adr/0005-request-scoped-workspace-execution.md).
