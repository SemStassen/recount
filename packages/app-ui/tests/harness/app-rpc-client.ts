import type {
  ActionCommand,
  ActionCommands,
  CommandEnvelopeOf,
} from "@recount/domain/command";
import { Effect, Fiber, Layer } from "effect";
import { FetchHttpClient } from "effect/http";
import type { Headers } from "effect/http";
import type { Rpc, RpcClientError } from "effect/rpc";
import { TestClock } from "effect/testing";

import { CommandRpcClient } from "../../src/command/command-rpc-client.ts";
import type {
  ActionFailure,
  ActionResult,
} from "../../src/command/command-rpc-client.ts";
import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";
import type { AppRpc } from "../../src/runtime/app-rpc-client.ts";

type AppRpcTag = Rpc.Tag<AppRpc>;

interface AppRpcCallOptions {
  readonly headers?: Headers.Input | undefined;
}

type AppRpcOf<Tag extends AppRpcTag> = Rpc.ExtractTag<AppRpc, Tag>;

type AppRpcHandler<Tag extends AppRpcTag> = (
  payload: Rpc.Payload<AppRpcOf<Tag>>,
  options: AppRpcCallOptions
) => Effect.Effect<
  Rpc.Success<AppRpcOf<Tag>>,
  Rpc.Error<AppRpcOf<Tag>> | RpcClientError.RpcClientError
>;

type AppRpcHandlers = {
  readonly [Tag in AppRpcTag]?: AppRpcHandler<Tag>;
};

interface AppRpcCall {
  readonly tag: AppRpcTag;
  readonly payload: unknown;
  readonly options: AppRpcCallOptions;
}

export interface AppRpcClientFake {
  readonly calls: ReadonlyArray<AppRpcCall>;
  readonly layer: Layer.Layer<AppRpcClient>;
}

/**
 * Answers the RPCs a test names and records every call. An RPC without a handler dies, so a
 * test fails when the code under test reaches the server in a way the test did not expect.
 */
export function fakeAppRpcClient(handlers: AppRpcHandlers): AppRpcClientFake {
  const calls: Array<AppRpcCall> = [];

  const call = (
    tag: AppRpcTag,
    payload: never,
    options: AppRpcCallOptions = {}
  ) => {
    calls.push({ tag, payload, options });

    const handler:
      | ((
          payload: never,
          options: AppRpcCallOptions
        ) => Effect.Effect<
          unknown,
          Rpc.Error<AppRpc> | RpcClientError.RpcClientError
        >)
      | undefined = handlers[tag];

    if (handler === undefined) {
      return Effect.die(new Error(`Unexpected RPC ${tag}`));
    }

    return handler(payload, options);
  };

  return {
    calls,
    layer: Layer.succeed(
      AppRpcClient,
      // SAFETY: each handler is typed by its tag, so a call reaches only the handler of its own RPC.
      // oxlint-disable-next-line anti-slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- The flat client's per-tag overloads cannot be implemented by one function.
      call as unknown as AppRpcClient["Service"]
    ),
  };
}

type ActionCommandTag = keyof ActionCommands;

interface CommandRpcOptions {
  readonly headers: Headers.Input;
}

type ActionRpcHandler<Tag extends ActionCommandTag> = (
  envelope: CommandEnvelopeOf<ActionCommands[Tag]["Type"]>,
  options: CommandRpcOptions
) => Effect.Effect<ActionResult<Tag>, ActionFailure<Tag>>;

type ActionRpcHandlers = {
  readonly [Tag in ActionCommandTag]?: ActionRpcHandler<Tag>;
};

export type SyncPushHandler = CommandRpcClient["Service"]["push"];

interface ActionCall {
  readonly envelope: CommandEnvelopeOf<ActionCommand>;
  readonly headers: Headers.Input;
}

/**
 * Answers `sync/push` with `push` and the Actions a test names, and records every call. A push
 * without `push`, or any other Action, dies.
 */
export function fakeCommandRpcClient({
  push = () => Effect.die(new Error("Unexpected sync push")),
  actions = {},
}: {
  readonly push?: SyncPushHandler;
  readonly actions?: ActionRpcHandlers;
}) {
  const pushes: Array<Parameters<SyncPushHandler>[0]> = [];
  const actionCalls: Array<ActionCall> = [];

  const sendTagged = <Tag extends ActionCommandTag>(
    tag: Tag,
    envelope: CommandEnvelopeOf<ActionCommands[Tag]["Type"]>,
    options: CommandRpcOptions
  ) =>
    // Like the RPC client, each run of the returned Effect is one call.
    Effect.suspend(() => {
      actionCalls.push({ envelope, headers: options.headers });

      const handler = actions[tag];

      if (handler === undefined) {
        return Effect.die(new Error(`Unexpected Action ${tag}`));
      }

      return handler(envelope, options);
    });

  return {
    pushes,
    actionCalls,
    layer: Layer.succeed(
      CommandRpcClient,
      CommandRpcClient.of({
        push: (payload, options) =>
          Effect.suspend(() => {
            pushes.push(payload);

            return push(payload, options);
          }),
        send: <Command extends ActionCommand>(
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
