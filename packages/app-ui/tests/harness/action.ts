import type { SyncCommand } from "@recount/domain/command";
import { WorkspaceMemberUsername } from "@recount/domain/workspace-member";
import {
  generateUuid,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { AppliedPushOutcome } from "@recount/protocol/rpc/sync";
import type { SyncPushOutcome } from "@recount/protocol/rpc/sync";
import { ActiveWorkspaceMemberView } from "@recount/protocol/rpc/workspace-member";
import { DateTime, Effect, ErrorReporter, Layer, Predicate } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import type { Action } from "../../src/action/action.ts";
import { runAction } from "../../src/action/run-action.ts";
import { CommandClient } from "../../src/command/command-client.ts";
import { CommandOutbox } from "../../src/command/command-outbox.ts";
import type { ToastContent } from "../../src/lib/make-exit-toast.ts";
import { Analytics } from "../../src/runtime/analytics.ts";
import { AuthClient } from "../../src/runtime/auth-client.ts";
import { confirmationDialogAtom } from "../../src/runtime/confirmation.ts";
import type { ConfirmationQuestion } from "../../src/runtime/confirmation.ts";
import { CurrentWorkspace } from "../../src/runtime/current-workspace.ts";
import { Navigation, Toaster } from "../../src/runtime/ui-services.ts";
import { fakeAtomRpcClient, fakeCommandRpcClient } from "./rpc-client.ts";
import type { SyncPushHandler } from "./rpc-client.ts";

type ConfirmationAnswer = "confirm" | "cancel";

interface ActionTestLayerOptions {
  readonly currentRoute?: string;
  readonly rpcHandlers?: Parameters<typeof fakeAtomRpcClient>[0];
  readonly serverOnlyCommands?: Parameters<
    typeof fakeCommandRpcClient
  >[0]["serverOnlyCommands"];
  readonly push?: SyncPushHandler;
  readonly respond?: (commands: ReadonlyArray<SyncCommand>) => SyncPushOutcome;
}

interface ActionTestOptions extends ActionTestLayerOptions {
  readonly answer?: ConfirmationAnswer;
  readonly selfWorkspaceMember?: ActiveWorkspaceMemberView;
}

const testWorkspaceId = WorkspaceId.make(generateUuid());

export const ownerWorkspaceMember = ActiveWorkspaceMemberView.make({
  status: "active",
  id: WorkspaceMemberId.make(generateUuid()),
  username: WorkspaceMemberUsername.make("Owner"),
  avatarUrl: null,
  userId: UserId.make(generateUuid()),
  role: "owner",
  createdAt: DateTime.makeUnsafe("2026-01-01T00:00:00Z"),
});

const answerConfirmationQuestions = Effect.fnUntraced(function* (
  answer: ConfirmationAnswer,
  questions: Array<ConfirmationQuestion>
) {
  const atomRegistry = yield* AtomRegistry.AtomRegistry;

  yield* Effect.acquireRelease(
    Effect.sync(() =>
      atomRegistry.subscribe(confirmationDialogAtom, (state) => {
        if (state.status !== "asking") {
          return;
        }

        questions.push(state.question);
        atomRegistry.set(confirmationDialogAtom, {
          status: answer === "confirm" ? "pending" : "closed",
          question: state.question,
        });
      })
    ),
    (unsubscribe) => Effect.sync(unsubscribe)
  );
});

const applyAll = (commands: ReadonlyArray<SyncCommand>) =>
  AppliedPushOutcome.make({
    results: commands.map((command) => ({ tag: command._tag, result: null })),
  });

export function makeActionTestLayer({
  currentRoute,
  rpcHandlers = {},
  serverOnlyCommands = {},
  push,
  respond = applyAll,
}: ActionTestLayerOptions = {}) {
  const pushed: Array<SyncCommand> = [];
  const toasts: Array<ToastContent> = [];
  const visited: Array<string | undefined> = [];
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
    Analytics.noopLayer,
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

  return {
    actionTestLayer,
    pushed,
    serverOnlyCommandCalls: commandRpcClient.serverOnlyCommandCalls,
    toasts,
    visited,
    reported,
    rpcCalls: atomRpcClient.calls,
  };
}

export async function runActionTest<Subject>(
  action: Action<Subject>,
  subject: Subject,
  {
    answer = "confirm",
    selfWorkspaceMember = ownerWorkspaceMember,
    ...layerOptions
  }: ActionTestOptions = {}
) {
  const { actionTestLayer, ...records } = makeActionTestLayer(layerOptions);
  const questions: Array<ConfirmationQuestion> = [];

  await Effect.runPromise(
    Effect.gen(function* () {
      yield* answerConfirmationQuestions(answer, questions);
      yield* runAction(action, subject, selfWorkspaceMember);
    }).pipe(
      Effect.catchTag("ToastedFailure", () => Effect.void),
      Effect.scoped,
      Effect.provide(actionTestLayer)
    )
  );

  return { ...records, questions };
}
