import { WorkspaceBusyError } from "@recount/kernel";
import { Duration, Effect, Schema } from "effect";
import type { Headers } from "effect/http";
import { Atom, AtomRegistry, Reactivity } from "effect/reactivity";

import { AtomRpcClient } from "#runtime/atom-rpc-client.ts";
import type {
  AtomRpcPayload,
  AtomRpcTag,
  NonWorkspaceAtomRpcTag,
} from "#runtime/atom-rpc-client.ts";
import { retryUnlessDesktopOutdated } from "#runtime/retry-unless-desktop-outdated.ts";
import { appAtomRuntime } from "#runtime/runtime.ts";

import { withRevalidation } from "./with-revalidation.ts";

interface RpcQueryOptions {
  readonly reactivityKeys?: ReadonlyArray<string> | undefined;
  readonly headers?: Headers.Input | undefined;
}

export const makeRpcQuery = <Tag extends AtomRpcTag>(
  tag: Tag,
  { reactivityKeys = [] }: Pick<RpcQueryOptions, "reactivityKeys"> = {}
) => {
  // The family compares its key by value, so the same payload and options are the same atom.
  const query = Atom.family(
    (key: {
      readonly payload: AtomRpcPayload<Tag>;
      readonly reactivityKeys: ReadonlyArray<string>;
      readonly headers: Headers.Input | undefined;
    }) =>
      appAtomRuntime
        .atom(
          Effect.gen(function* () {
            const atomRpcClient = yield* AtomRpcClient;

            return yield* atomRpcClient.send(tag, key.payload, {
              headers: key.headers,
            });
          })
        )
        .pipe(
          appAtomRuntime.factory.withReactivity(key.reactivityKeys),
          Atom.setIdleTTL(Duration.seconds(30)),
          withRevalidation
        )
  );

  return (payload: AtomRpcPayload<Tag>, options: RpcQueryOptions = {}) =>
    query({
      payload,
      reactivityKeys: options.reactivityKeys ?? reactivityKeys,
      headers: options.headers,
    });
};

export const rpcQuery = <Tag extends NonWorkspaceAtomRpcTag>(
  tag: Tag,
  options: Pick<RpcQueryOptions, "reactivityKeys"> = {}
) => makeRpcQuery(tag, options);

export const sendRpcMutation = Effect.fnUntraced(function* <
  Tag extends AtomRpcTag,
>(
  tag: Tag,
  payload: AtomRpcPayload<Tag>,
  {
    reactivityKeys,
    headers,
  }: {
    readonly reactivityKeys: ReadonlyArray<string>;
    readonly headers?: Headers.Input | undefined;
  }
) {
  const atomRpcClient = yield* AtomRpcClient;
  const reactivity = yield* Reactivity.Reactivity;
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  return yield* reactivity.mutation(
    reactivityKeys,
    retryUnlessDesktopOutdated(atomRpcClient.send(tag, payload, { headers }), {
      isRetryable: (error) => Schema.is(WorkspaceBusyError)(error),
      atomRegistry,
    })
  );
});

export const rpcMutation = <Tag extends NonWorkspaceAtomRpcTag>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys: ReadonlyArray<string> }
) =>
  Effect.fn(tag)(function* (payload: AtomRpcPayload<Tag>) {
    return yield* sendRpcMutation(tag, payload, { reactivityKeys });
  });
