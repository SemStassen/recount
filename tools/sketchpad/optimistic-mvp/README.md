# Optimistic Shared Core MVP

This is a throwaway sketch of the shared module architecture.

It imports the real `@recount/time-tracking` module directly. The demo shows how client and server runtimes can wrap the same command module differently.

## Run

Install dependencies from this folder, then run Vite.

```sh
bun install
bun run dev
```

You can also run the non-DOM smoke test:

```sh
bun run smoke
```

## What It Demonstrates

- One shared domain core interprets commands with Effect.
- Client and server use different adapters over the same core.
- Client applies optimistic changes to a local `KeyValueStore.layerMemory` store.
- Server applies authoritative changes to its own `KeyValueStore.layerMemory` store.
- Server wraps command handling with per-command authz.
- Client reconciles success or rolls back on rejection.
- `Timer` and `TimeEntry` are distinct domain entities over one conceptual `tracked_time` store.

## Files

- `src/runtime-client.ts`: best-effort optimistic runtime.
- `src/runtime-server.ts`: authoritative runtime with authz before shared command handling.
- `src/memory-store.ts`: Effect `KeyValueStore` adapter for the module repository port plus changeset application.
- `src/time-tracking-demo.ts`: demo command factories and browser serialization helpers.

## Authz Demo

The demo actor has permission for `timer.start` and `timer.stop`, but not `timeEntry.create`.

`timeEntry.create` still runs optimistically on the client because the shared module says it is optimistic. The server runtime then rejects it in `authorizeCommand`, and the client rolls back to its previous snapshot.

## Commands

- `timer.start`
- `timer.stop`
- `timeEntry.create`

## Invariant

Only one `Timer` can exist at a time.

The client enforces this optimistically from local state. The server enforces it authoritatively from server state.
