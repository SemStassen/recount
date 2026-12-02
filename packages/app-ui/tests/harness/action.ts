import type { SyncCommand } from "@recount/domain/command";
import { generateUuid, WorkspaceId } from "@recount/kernel";
import { AppliedPushOutcome } from "@recount/protocol/rpc/sync";
import type { SyncPushOutcome } from "@recount/protocol/rpc/sync";
import { Effect, ErrorReporter, Layer, Predicate } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import type { Action } from "../../src/action/action.ts";
import { CommandClient } from "../../src/command/command-client.ts";
import { CommandOutbox } from "../../src/command/command-outbox.ts";
import type { ToastContent } from "../../src/lib/exit-toast.ts";
import { AuthClient } from "../../src/runtime/auth-client.ts";
import { CurrentWorkspace } from "../../src/runtime/current-workspace.ts";
import {
  askConfirmation,
  Confirmation,
  Navigation,
  Toaster,
} from "../../src/runtime/ui-services.ts";
import type { ConfirmationPrompt } from "../../src/runtime/ui-services.ts";
import { fakeAtomRpcClient, fakeCommandRpcClient } from "./rpc-client.ts";
import type { SyncPushHandler } from "./rpc-client.ts";

interface ActionTestOptions {
  readonly answer?: "confirm" | "cancel";
  readonly currentRoute?: string;
  readonly rpcHandlers?: Parameters<typeof fakeAtomRpcClient>[0];
  readonly serverOnlyCommands?: Parameters<
    typeof fakeCommandRpcClient
  >[0]["serverOnlyCommands"];
  readonly push?: SyncPushHandler;
  readonly respond?: (commands: ReadonlyArray<SyncCommand>) => SyncPushOutcome;
}

const testWorkspaceId = WorkspaceId.make(generateUuid());

const applyAll = (commands: ReadonlyArray<SyncCommand>) =>
  AppliedPushOutcome.make({
    results: commands.map((command) => ({ tag: command._tag, result: null })),
  });

export async function runActionTest<Subject>(
  action: Action<Subject>,
  subject: Subject,
  {
    answer = "confirm",
    currentRoute,
    rpcHandlers = {},
    serverOnlyCommands = {},
    push,
    respond = applyAll,
  }: ActionTestOptions = {}
) {
  const pushed: Array<SyncCommand> = [];
  const toasts: Array<ToastContent> = [];
  const visited: Array<string | undefined> = [];
  const questions: Array<ConfirmationPrompt> = [];
  const reported: Array<unknown> = [];

  const atomRpcClient = fakeAtomRpcClient(rpcHandlers);

  const commandRpcClient = fakeCommandRpcClient({
    push:
      push ??
      (({ commands }) =>
        Effect.sync(() => {
          pushed.push(...commands);

          return respond(commands);
        })),
    serverOnlyCommands,
  });

  const commandLayer = CommandClient.layer.pipe(
    Layer.provide(CommandOutbox.layer),
    Layer.provide(commandRpcClient.layer)
  );

  const actionTestLayer = Layer.mergeAll(
    commandLayer,
    AuthClient.layer,
    Layer.succeed(CurrentWorkspace, { id: testWorkspaceId }),
    Layer.succeed(Toaster, {
      add: (toast) =>
        Effect.sync(() => {
          toasts.push(toast);
        }),
    }),
    Layer.succeed(Navigation, {
      navigateTo: (options) =>
        Effect.sync(() => {
          visited.push(Predicate.isString(options.to) ? options.to : undefined);
        }),
      isOnRoute: (options) =>
        Effect.sync(
          () => currentRoute === undefined || currentRoute === options.to
        ),
    }),
    Layer.succeed(Confirmation, {
      ask: (confirmation) =>
        Effect.sync(() => {
          questions.push(confirmation);

          return answer === "confirm";
        }),
    })
  ).pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        atomRpcClient.layer,
        Reactivity.layer,
        AtomRegistry.layer,
        ErrorReporter.layer([
          ErrorReporter.make(({ error }) => {
            reported.push(error);
          }),
        ])
      )
    )
  );

  const run = Effect.gen(function* () {
    const question = action.confirmation(subject);

    if (question !== null && !(yield* askConfirmation(question))) {
      return;
    }

    yield* action.run(subject);
  });

  await Effect.runPromise(
    run.pipe(
      Effect.catchTag("ToastedFailure", () => Effect.void),
      Effect.provide(actionTestLayer)
    )
  );

  return {
    pushed,
    serverOnlyCommandCalls: commandRpcClient.serverOnlyCommandCalls,
    toasts,
    visited,
    questions,
    reported,
    rpcCalls: atomRpcClient.calls,
  };
}
