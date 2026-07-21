import { Authorization, Permissions } from "@recount/authorization";
import {
  CreateTimeEntry,
  DeleteTimeEntry,
  StartTimer,
  StopTimer,
  TimeTrackingCommands,
  UpdateTimeEntry,
} from "@recount/time-tracking";
import { Context, Effect, Layer } from "effect";

import type { WorkspaceContextShape } from "../auth/workspace-context";
import { WorkspaceContext } from "../auth/workspace-context";
import { WorkspaceMemberContext } from "../auth/workspace-member-context";
import { makeCommandHandler } from "../command-handler";

export class TimeTrackingFlows extends Context.Service<TimeTrackingFlows>()(
  "@recount/runtime-server/TimeTrackingFlows",
  {
    make: Effect.gen(function* () {
      const authorization = yield* Authorization;
      const commands = yield* TimeTrackingCommands;
      const handleCommand = yield* makeCommandHandler;

      const requireOwnTimeManagement = (context: WorkspaceContextShape) =>
        authorization.require({
          permission: Permissions.TimeTracking.ManageOwn,
          role: context.role,
        });

      return {
        startTimer: (payload: typeof StartTimer.Command.Encoded) =>
          Effect.gen(function* () {
            const workspace = yield* WorkspaceContext;
            const member = yield* WorkspaceMemberContext;
            const scope = {
              workspaceId: workspace.workspaceId,
              workspaceMemberId: member.workspaceMemberId,
            };
            return yield* handleCommand({
              schema: StartTimer.Command,
              payload,
              authorize: () => requireOwnTimeManagement(workspace),
              run: (command) => commands.start({ scope, command }),
            });
          }),
        stopTimer: (payload: typeof StopTimer.Command.Encoded) =>
          Effect.gen(function* () {
            const workspace = yield* WorkspaceContext;
            const member = yield* WorkspaceMemberContext;
            const scope = {
              workspaceId: workspace.workspaceId,
              workspaceMemberId: member.workspaceMemberId,
            };
            return yield* handleCommand({
              schema: StopTimer.Command,
              payload,
              authorize: () => requireOwnTimeManagement(workspace),
              run: (command) =>
                commands.stop({
                  scope,
                  command,
                }),
            });
          }),
        createTimeEntry: (payload: typeof CreateTimeEntry.Command.Encoded) =>
          Effect.gen(function* () {
            const workspace = yield* WorkspaceContext;
            const member = yield* WorkspaceMemberContext;
            const scope = {
              workspaceId: workspace.workspaceId,
              workspaceMemberId: member.workspaceMemberId,
            };
            return yield* handleCommand({
              schema: CreateTimeEntry.Command,
              payload,
              authorize: () => requireOwnTimeManagement(workspace),
              run: (command) => commands.create({ scope, command }),
            });
          }),
        updateTimeEntry: (payload: typeof UpdateTimeEntry.Command.Encoded) =>
          Effect.gen(function* () {
            const workspace = yield* WorkspaceContext;
            const member = yield* WorkspaceMemberContext;
            const scope = {
              workspaceId: workspace.workspaceId,
              workspaceMemberId: member.workspaceMemberId,
            };
            return yield* handleCommand({
              schema: UpdateTimeEntry.Command,
              payload,
              authorize: () => requireOwnTimeManagement(workspace),
              run: (command) => commands.update({ scope, command }),
            });
          }),
        deleteTimeEntry: (payload: typeof DeleteTimeEntry.Command.Encoded) =>
          Effect.gen(function* () {
            const workspace = yield* WorkspaceContext;
            const member = yield* WorkspaceMemberContext;
            const scope = {
              workspaceId: workspace.workspaceId,
              workspaceMemberId: member.workspaceMemberId,
            };
            return yield* handleCommand({
              schema: DeleteTimeEntry.Command,
              payload,
              authorize: () => requireOwnTimeManagement(workspace),
              run: (command) =>
                commands.delete({
                  scope,
                  command,
                }),
            });
          }),
      } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(
    TimeTrackingFlows,
    TimeTrackingFlows.make
  );
}
