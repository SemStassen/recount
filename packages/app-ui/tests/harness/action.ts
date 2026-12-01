import type { SyncCommand } from "@recount/domain/command";
import { WorkspaceName } from "@recount/domain/workspace";
import {
  ActiveWorkspaceMember,
  WorkspaceMemberUsername,
} from "@recount/domain/workspace-member";
import {
  generateUuid,
  Slug,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { AppliedPushOutcome } from "@recount/protocol/rpc/sync";
import type { SyncPushOutcome } from "@recount/protocol/rpc/sync";
import { DateTime, Effect, ErrorReporter, Layer } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import { CommandClient } from "../../src/command/command-client.ts";
import { CommandOutbox } from "../../src/command/command-outbox.ts";
import type { ActionViewer } from "../../src/lib/action.ts";
import type { ToastContent } from "../../src/lib/exit-toast.ts";
import {
  Confirm,
  Navigation,
  Toasts,
} from "../../src/runtime/action-services.ts";
import type {
  ActionConfirmation,
  ActionServices,
} from "../../src/runtime/action-services.ts";
import { BetterAuthClient } from "../../src/runtime/better-auth-client.ts";
import { CurrentWorkspace } from "../../src/runtime/current-workspace.ts";
import { fakeAtomRpcClient, fakeCommandRpcClient } from "./rpc-client.ts";
import type { SyncPushHandler } from "./rpc-client.ts";

interface ActionTestOptions {
  readonly answer?: "confirm" | "cancel";
  readonly currentRoute?: string;
  readonly rpcHandlers?: Parameters<typeof fakeAtomRpcClient>[0];
  readonly actions?: Parameters<typeof fakeCommandRpcClient>[0]["actions"];
  readonly push?: SyncPushHandler;
  readonly respond?: (commands: ReadonlyArray<SyncCommand>) => SyncPushOutcome;
}

export const viewer: ActionViewer = {
  self: {
    ...ActiveWorkspaceMember.make({
      status: "active",
      id: WorkspaceMemberId.make(generateUuid()),
      username: WorkspaceMemberUsername.make("Owner"),
      avatarFileId: null,
      userId: UserId.make(generateUuid()),
      role: "owner",
    }),
    avatarUrl: null,
    createdAt: DateTime.nowUnsafe(),
  },
  workspace: {
    id: WorkspaceId.make(generateUuid()),
    name: WorkspaceName.make("Design"),
    slug: Slug.make("design"),
    timeZone: DateTime.zoneMakeNamedUnsafe("UTC"),
    logoUrl: null,
  },
};

const applyAll = (commands: ReadonlyArray<SyncCommand>) =>
  AppliedPushOutcome.make({
    results: commands.map((command) => ({ tag: command._tag, result: null })),
  });

export async function runActionTest(
  run: Effect.Effect<void, never, ActionServices>,
  {
    answer = "confirm",
    currentRoute,
    rpcHandlers = {},
    actions = {},
    push,
    respond = applyAll,
  }: ActionTestOptions = {}
) {
  const pushed: Array<SyncCommand> = [];
  const toasts: Array<ToastContent> = [];
  const visited: Array<string | undefined> = [];
  const questions: Array<ActionConfirmation> = [];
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
    actions,
  });

  const commandLayer = CommandClient.layer.pipe(
    Layer.provide(CommandOutbox.layer),
    Layer.provide(commandRpcClient.layer)
  );

  const actionTestLayer = Layer.mergeAll(
    commandLayer,
    BetterAuthClient.layer,
    Layer.succeed(CurrentWorkspace, { id: viewer.workspace.id }),
    Layer.succeed(Toasts, {
      add: (toast) =>
        Effect.sync(() => {
          toasts.push(toast);
        }),
    }),
    Layer.succeed(Navigation, {
      navigateTo: (options) =>
        Effect.sync(() => {
          visited.push(options.to);
        }),
      navigateAwayFrom: (from, to) =>
        Effect.sync(() => {
          if (currentRoute === undefined || currentRoute === from.to) {
            visited.push(to.to);
          }
        }),
    }),
    Layer.succeed(Confirm, {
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

  await Effect.runPromise(run.pipe(Effect.provide(actionTestLayer)));

  return {
    pushed,
    actionCalls: commandRpcClient.actionCalls,
    toasts,
    visited,
    questions,
    reported,
    rpcCalls: atomRpcClient.calls,
  };
}
