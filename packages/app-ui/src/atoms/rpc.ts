import { WorkspaceBusyError } from "@recount/kernel";
import type { WorkspaceId } from "@recount/kernel";
import { workspaceHeaders } from "@recount/protocol/workspace";
import { Duration, Effect, Schema } from "effect";
import type { Headers } from "effect/http";
import { Atom, AtomRegistry, Reactivity } from "effect/reactivity";

import { AtomRpcClient } from "#runtime/atom-rpc-client.ts";
import type {
  AtomRpcPayload,
  AtomRpcTag,
  UserAtomRpcTag,
  WorkspaceAtomRpcTag,
} from "#runtime/atom-rpc-client.ts";
import { CurrentWorkspace } from "#runtime/current-workspace.ts";
import { retryUnlessDesktopOutdated } from "#runtime/retry-unless-desktop-outdated.ts";
import { appAtomRuntime } from "#runtime/runtime.ts";

import { withRevalidation } from "./with-revalidation.ts";

interface RpcQueryOptions {
  readonly reactivityKeys?: ReadonlyArray<string> | undefined;
  readonly headers?: Headers.Input | undefined;
}

type WorkspaceReactivityKeys = (
  workspaceId: WorkspaceId
) => ReadonlyArray<string>;

const makeQueryFamily = <Tag extends AtomRpcTag>(tag: Tag) =>
  // The family compares its key by value, so the same payload and options are the same atom.
  Atom.family(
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

const sendRequest = Effect.fnUntraced(function* <Tag extends AtomRpcTag>(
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

export const userQuery = <Tag extends UserAtomRpcTag>(
  tag: Tag,
  { reactivityKeys = [] }: Pick<RpcQueryOptions, "reactivityKeys"> = {}
) => {
  const query = makeQueryFamily(tag);

  return (payload: AtomRpcPayload<Tag>, options: RpcQueryOptions = {}) =>
    query({
      payload,
      reactivityKeys: options.reactivityKeys ?? reactivityKeys,
      headers: options.headers,
    });
};

export const userRequest = <Tag extends UserAtomRpcTag>(
  tag: Tag,
  {
    reactivityKeys = [],
  }: { readonly reactivityKeys?: ReadonlyArray<string> } = {}
) =>
  Effect.fn(tag)(function* (payload: AtomRpcPayload<Tag>) {
    return yield* sendRequest(tag, payload, { reactivityKeys });
  });

export const workspaceQuery = <Tag extends WorkspaceAtomRpcTag>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys: WorkspaceReactivityKeys }
) => {
  const query = makeQueryFamily(tag);

  return (workspaceId: WorkspaceId, payload: AtomRpcPayload<Tag>) =>
    query({
      payload,
      headers: workspaceHeaders(workspaceId),
      reactivityKeys: reactivityKeys(workspaceId),
    });
};

export const workspaceRequest = <Tag extends WorkspaceAtomRpcTag>(
  tag: Tag,
  { reactivityKeys }: { readonly reactivityKeys?: WorkspaceReactivityKeys } = {}
) =>
  Effect.fn(tag)(function* (payload: AtomRpcPayload<Tag>) {
    const currentWorkspace = yield* CurrentWorkspace;

    return yield* sendRequest(tag, payload, {
      reactivityKeys: reactivityKeys?.(currentWorkspace.id) ?? [],
      headers: workspaceHeaders(currentWorkspace.id),
    });
  });
