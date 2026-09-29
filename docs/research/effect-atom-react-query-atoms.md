# Effect Atom React Query Atoms

## Question

How HazelChat consumes Effect Atom query atoms, and the appropriate pattern for Recount's `Timer`.

## Findings

`AtomRpc.Service.query` returns `Atom<AsyncResult<Success, Error>>` for a non-streaming RPC. It is therefore not the RPC success value itself; React consumers must handle `Initial`, `Success`, and `Failure`. [Effect AtomRpc source](https://github.com/Effect-TS/effect/blob/main/packages/effect/src/unstable/reactivity/AtomRpc.ts#L66-L102)

`useAtomValue` subscribes to and returns an atom's raw value. It does not unwrap an `AsyncResult`. [Effect React hooks source](https://github.com/Effect-TS/effect/blob/main/packages/atom/react/src/Hooks.ts#L80-L90)

An `AsyncResult` carries both a variant and a `waiting` flag. A failure can retain the most recent successful value in `previousSuccess`; `AsyncResult.getOrElse` returns that available current-or-previous value. [AsyncResult model and accessors](https://github.com/Effect-TS/effect/blob/main/packages/effect/src/unstable/reactivity/AsyncResult.ts#L35-L38) [failure value retention](https://github.com/Effect-TS/effect/blob/main/packages/effect/src/unstable/reactivity/AsyncResult.ts#L214-L218) [getOrElse](https://github.com/Effect-TS/effect/blob/main/packages/effect/src/unstable/reactivity/AsyncResult.ts#L341-L357)

`useAtomSuspense` is the alternative when a surrounding Suspense boundary should own the initial loading UI. It suspends for `Initial` (and optionally `waiting`) and throws failures unless `includeFailure` is true, so it requires a deliberate Suspense/error-boundary design. [Effect React hooks source](https://github.com/Effect-TS/effect/blob/main/packages/atom/react/src/Hooks.ts#L245-L261)

## HazelChat

HazelChat uses `@effect/atom-react` and creates RPC query atoms with `HazelRpcClient.query`, for example `userAtom`. [Hazel source](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/lib/auth.tsx#L1-L16)

Its UI consumes these atoms with `useAtomValue` and branches on the raw `AsyncResult` instead of Suspense. `useAuth` treats `Initial` or `waiting` as loading, exposes `AsyncResult.getOrElse(..., () => null)` as the value, and exposes `AsyncResult.error` separately. [Hazel source](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/lib/auth.tsx#L25-L40) Its join route follows the same pattern before rendering the successful organization. [Hazel source](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/routes/join/%24slug.tsx#L37-L40) [Hazel source](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/routes/join/%24slug.tsx#L102-L134)

HazelChat also uses `AsyncResult.builder` in components that need explicit rendering of loading, success, and failure states. [Hazel source](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/apps/web/src/components/chat-sync/add-connection-modal.tsx#L50-L72)

HazelChat's application source has no `useAtomSuspense` usage. Its lockfile pins beta.57, whereas Recount's lockfile resolves RC.112 (the catalog declares RC.108). The state model and hooks are useful evidence, but HazelChat is not a version-matched implementation template. [Hazel lockfile](https://github.com/HazelChat/hazel/blob/f033d6058021f0cac6a4e461c902122eab32ed91/bun.lock#L598) [Recount catalog](../../package.json)

## Recommendation For Timer

Keep `useAtomValue(getActiveTimerQuery)` and explicitly render its `AsyncResult`; do not treat `timer` as a `Timer`. `getActiveTimerQuery` is a non-stream RPC query whose success payload is `Timer | null`, so the UI has two distinct successful states: an active timer and no active timer. [Recount atom](../../packages/interface/src/atoms/time-entry-atoms.ts) [Recount RPC contract](../../packages/protocol/src/rpc/v1/time-tracking.ts#L102-L110) [AtomRpc query type](https://github.com/Effect-TS/effect/blob/main/packages/effect/src/unstable/reactivity/AtomRpc.ts#L82-L102)

For this compact, always-visible control, prefer inline state rendering over `useAtomSuspense`: show a small pending state for `Initial`, render the stopped/no-active-timer UI for successful `null`, render elapsed time and stop controls for successful `Timer`, and render a recoverable error/retry affordance for `Failure`. During a refresh, preserve a current or previous timer with `AsyncResult.getOrElse` and use `waiting` only for non-disruptive pending feedback. This keeps a previously known timer visible instead of replacing it with a spinner after a transient refresh failure. Add Suspense only if the route already has a suitable loading and error-boundary contract.

No application code was modified for this research note.
