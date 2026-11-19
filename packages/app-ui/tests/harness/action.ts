import type { SyncCommand } from "@recount/domain/sync";
import { CommandOutcome } from "@recount/protocol/rpc/v1";
import { Effect, Layer } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import type { ActionRun } from "../../src/lib/action.ts";
import type { ToastContent } from "../../src/lib/exit-toast.ts";
import {
  Confirm,
  Navigation,
  Toasts,
} from "../../src/runtime/action-services.ts";
import { AppRpcClient } from "../../src/runtime/app-rpc-client.ts";
import { CommandOutbox } from "../../src/sync/command-outbox.ts";

type PushCall = (
  tag: "v1/sync/push",
  payload: { readonly commands: ReadonlyArray<SyncCommand> }
) => Effect.Effect<ReadonlyArray<CommandOutcome>>;

interface ActionTestOptions {
  readonly answer?: "confirm" | "cancel";
  readonly respond?: (
    commands: ReadonlyArray<SyncCommand>
  ) => ReadonlyArray<CommandOutcome>;
}

const applyAll = (commands: ReadonlyArray<SyncCommand>) =>
  commands.map(({ commandId }) =>
    CommandOutcome.cases.Applied.make({ commandId })
  );

export async function runActionTest(
  run: ActionRun,
  { answer = "confirm", respond = applyAll }: ActionTestOptions = {}
) {
  const pushed: Array<SyncCommand> = [];
  const toasts: Array<ToastContent> = [];
  const visited: Array<string | undefined> = [];

  const push: PushCall = (_tag, { commands }) =>
    Effect.sync(() => {
      pushed.push(...commands);

      return respond(commands);
    });

  const actionTestLayer = Layer.mergeAll(
    CommandOutbox.layer,
    Layer.succeed(Toasts, {
      add: (toast) =>
        Effect.sync(() => {
          toasts.push(toast);
        }),
    }),
    Layer.succeed(Navigation, {
      navigate: (options) =>
        Effect.sync(() => {
          visited.push(options.to);
        }),
    }),
    Layer.succeed(Confirm, {
      ask: (_confirmation, write) =>
        answer === "confirm" ? Effect.asVoid(write) : Effect.void,
    })
  ).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        Layer.succeed(
          AppRpcClient,
          // SAFETY: actions under test call only `v1/sync/push`, with the matching payload.
          // oxlint-disable-next-line anti-slop/no-chained-type-assertions, typescript/no-unsafe-type-assertion -- The flat client's overloads cannot be implemented by one fake.
          push as unknown as AppRpcClient["Service"]
        ),
        Reactivity.layer,
        AtomRegistry.layer
      )
    )
  );

  await Effect.runPromise(run.pipe(Effect.provide(actionTestLayer)));

  return { pushed, toasts, visited };
}
