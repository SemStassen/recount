import type {
  ServerOnlyCommand,
  ServerOnlyCommands,
  CommandEnvelopeOf,
} from "@recount/domain/command";
import type { QueryRpcs } from "@recount/protocol/rpc";
import { Effect, Fiber, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import type { Headers } from "effect/http";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";
import { TestClock } from "effect/testing";

import { CommandRpcClient } from "../../src/command/command-rpc-client.ts";
import type {
  ServerOnlyFailure,
  ServerOnlyResult,
} from "../../src/command/command-rpc-client.ts";
import { AtomRpcClient } from "../../src/runtime/atom-rpc-client.ts";
import type {
  AtomRpcPayload,
  AtomRpcTag,
} from "../../src/runtime/atom-rpc-client.ts";

type AtomRpcOptions = Parameters<AtomRpcClient["Service"]["send"]>[2];

type AtomRpcsByTag = Rpc.ByTag<RpcGroup.Rpcs<typeof QueryRpcs>>;

type AtomRpcCalls = {
  readonly [Tag in AtomRpcTag]: (
    payload: AtomRpcPayload<Tag>,
    options: AtomRpcOptions
  ) => Effect.Effect<
    Rpc.Success<AtomRpcsByTag[Tag]>,
    Rpc.Error<AtomRpcsByTag[Tag]> | RpcClientError.RpcClientError
  >;
};

interface AtomRpcCall {
  readonly tag: AtomRpcTag;
  readonly payload: unknown;
  readonly options: AtomRpcOptions;
}

/**
 * Answers the RPCs a test names and records every call. An RPC without a handler dies, so a
 * test fails when the code under test reaches the server in a way the test did not expect.
 */
export function fakeAtomRpcClient(handlers: Partial<AtomRpcCalls>) {
  const calls: Array<AtomRpcCall> = [];

  return {
    calls,
    layer: Layer.succeed(
      AtomRpcClient,
      AtomRpcClient.of({
        send: (tag, payload, options) =>
          Effect.suspend(() => {
            calls.push({ tag, payload, options });

            const handler = handlers[tag];

            if (handler === undefined) {
              return Effect.die(new Error(`Unexpected RPC ${tag}`));
            }

            return handler(payload, options);
          }),
      })
    ),
  };
}

type ServerOnlyCommandTag = keyof ServerOnlyCommands;

type CommandRpcOptions = Parameters<CommandRpcClient["Service"]["push"]>[1];

type ServerOnlyCommandRpcCalls = {
  readonly [Tag in ServerOnlyCommandTag]: (
    envelope: CommandEnvelopeOf<ServerOnlyCommands[Tag]["Type"]>,
    options: CommandRpcOptions
  ) => Effect.Effect<ServerOnlyResult<Tag>, ServerOnlyFailure<Tag>>;
};

export type SyncPushHandler = CommandRpcClient["Service"]["push"];

interface ServerOnlyCall {
  readonly envelope: CommandEnvelopeOf<ServerOnlyCommand>;
  readonly headers: Headers.Input;
}

/**
 * Answers `sync/push` with `push` and the Server-only Commands a test names, and records every call. A push
 * without `push`, or any other Server-only Command, dies.
 */
export function fakeCommandRpcClient({
  push = () => Effect.die(new Error("Unexpected sync push")),
  serverOnlyCommands = {},
}: {
  readonly push?: SyncPushHandler;
  readonly serverOnlyCommands?: Partial<ServerOnlyCommandRpcCalls>;
}) {
  const pushes: Array<Parameters<SyncPushHandler>[0]> = [];
  const serverOnlyCalls: Array<ServerOnlyCall> = [];

  const sendTagged = <Tag extends ServerOnlyCommandTag>(
    tag: Tag,
    envelope: CommandEnvelopeOf<ServerOnlyCommands[Tag]["Type"]>,
    options: CommandRpcOptions
  ) =>
    // Like the RPC client, each run of the returned Effect is one call.
    Effect.suspend(() => {
      serverOnlyCalls.push({ envelope, headers: options.headers });

      const handler = serverOnlyCommands[tag];

      if (handler === undefined) {
        return Effect.die(new Error(`Unexpected Server-only Command ${tag}`));
      }

      return handler(envelope, options);
    });

  return {
    pushes,
    serverOnlyCalls,
    layer: Layer.succeed(
      CommandRpcClient,
      CommandRpcClient.of({
        push: (payload, options) =>
          Effect.suspend(() => {
            pushes.push(payload);

            return push(payload, options);
          }),
        send: <Command extends ServerOnlyCommand>(
          envelope: CommandEnvelopeOf<Command>,
          options: CommandRpcOptions
        ) =>
          sendTagged<Command["_tag"]>(envelope.command._tag, envelope, options),
      })
    ),
  };
}

/** Answers every HTTP request with `status` and `body`, and records each request. */
export function answerEveryRequest(status: number, body: string | null = null) {
  const requests: Array<Request> = [];

  // oxlint-disable-next-line eslint/require-await -- `fetch` returns a Promise, and the fake answers without waiting.
  const fetch: typeof globalThis.fetch = async (input, init) => {
    requests.push(new Request(input, init));

    return new Response(body, { status });
  };

  return {
    requests,
    layer: Layer.succeed(FetchHttpClient.Fetch, fetch),
  };
}

/** Runs `effect` and moves the test clock on until it ends, so its retries go without waiting. */
export const exitWhileTimePasses = Effect.fnUntraced(function* <A, E, R>(
  effect: Effect.Effect<A, E, R>
) {
  const fiber = yield* Effect.forkChild(Effect.exit(effect));

  while (fiber.pollUnsafe() === undefined) {
    // A fake fetch answers in a Promise, which the test clock does not wait for.
    yield* TestClock.withLive(Effect.sleep("1 millis"));
    yield* TestClock.adjust("10 seconds");
  }

  return yield* Fiber.join(fiber);
});
