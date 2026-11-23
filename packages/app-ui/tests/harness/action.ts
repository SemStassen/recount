import type { SyncCommand } from "@recount/domain/sync";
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
import { CommandOutcome } from "@recount/protocol/rpc";
import { DateTime, Effect, ErrorReporter, Layer } from "effect";
import { AtomRegistry, Reactivity } from "effect/reactivity";

import type { ActionRun, ActionViewer } from "../../src/lib/action.ts";
import type { ToastContent } from "../../src/lib/exit-toast.ts";
import {
  Confirm,
  Navigation,
  Toasts,
} from "../../src/runtime/action-services.ts";
import type { ActionConfirmation } from "../../src/runtime/action-services.ts";
import { BetterAuthClient } from "../../src/runtime/better-auth-client.ts";
import { CurrentWorkspace } from "../../src/runtime/current-workspace.ts";
import { CommandOutbox } from "../../src/sync/command-outbox.ts";
import { fakeAppRpcClient } from "./app-rpc-client.ts";
import type { AppRpcHandlers } from "./app-rpc-client.ts";

interface ActionTestOptions {
  readonly answer?: "confirm" | "cancel";
  readonly currentRoute?: string;
  readonly handlers?: AppRpcHandlers;
  readonly respond?: (
    commands: ReadonlyArray<SyncCommand>
  ) => ReadonlyArray<CommandOutcome>;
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
  commands.map(({ commandId }) =>
    CommandOutcome.cases.Applied.make({ commandId })
  );

export async function runActionTest(
  run: ActionRun,
  {
    answer = "confirm",
    currentRoute,
    handlers = {},
    respond = applyAll,
  }: ActionTestOptions = {}
) {
  const pushed: Array<SyncCommand> = [];
  const toasts: Array<ToastContent> = [];
  const visited: Array<string | undefined> = [];
  const questions: Array<ActionConfirmation> = [];
  const reported: Array<unknown> = [];

  const appRpcClient = fakeAppRpcClient({
    "sync/push": ({ commands }) =>
      Effect.sync(() => {
        pushed.push(...commands);

        return respond(commands);
      }),
    ...handlers,
  });

  const actionTestLayer = Layer.mergeAll(
    CommandOutbox.layer,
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
        appRpcClient.layer,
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
    toasts,
    visited,
    questions,
    reported,
    calls: appRpcClient.calls,
  };
}
