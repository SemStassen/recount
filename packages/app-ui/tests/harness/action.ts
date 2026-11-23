import type { SyncCommand } from "@recount/domain/sync";
import { CommandOutcome } from "@recount/protocol/rpc";
import { Effect, Layer } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import type { ActionRun } from "../../src/lib/action.ts";
import type { ToastContent } from "../../src/lib/exit-toast.ts";
import {
  Confirm,
  Navigation,
  Toasts,
} from "../../src/runtime/action-services.ts";
import { CommandOutbox } from "../../src/sync/command-outbox.ts";
import { fakeAppRpcClient } from "./app-rpc-client.ts";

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

  const appRpcClient = fakeAppRpcClient({
    "sync/push": ({ commands }) =>
      Effect.sync(() => {
        pushed.push(...commands);

        return respond(commands);
      }),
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
      Layer.mergeAll(appRpcClient.layer, Reactivity.layer, AtomRegistry.layer)
    )
  );

  await Effect.runPromise(run.pipe(Effect.provide(actionTestLayer)));

  return { pushed, toasts, visited };
}
