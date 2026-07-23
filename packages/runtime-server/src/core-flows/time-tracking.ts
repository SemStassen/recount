import { Authorization, Permissions } from "@recount/authorization";
import type { WorkspaceRole } from "@recount/core";
import {
  CreateTimeEntry,
  DeleteTimeEntry,
  StartTimer,
  StopTimer,
  TimeTrackingCommands,
  UpdateTimeEntry,
} from "@recount/time-tracking";
import { Context, Effect, Layer } from "effect";

import { WorkspaceContext } from "../auth/workspace-context";
import { WorkspaceMemberContext } from "../auth/workspace-member-context";
import { makeCommandExecutor } from "../command-executor";

export class TimeTrackingFlows extends Context.Service<TimeTrackingFlows>()(
  "@recount/runtime-server/TimeTrackingFlows",
  {
    make: Effect.gen(function* () {
      const authorization = yield* Authorization;
      const commands = yield* TimeTrackingCommands;
      const executeCommand = yield* makeCommandExecutor;

      const requireOwnTimeManagement = (role: WorkspaceRole) =>
        authorization.require({
          permission: Permissions.TimeTracking.ManageOwn,
          role,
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
            return yield* executeCommand({
              schema: StartTimer.Command,
              payload,
              authorizeRequest: () => requireOwnTimeManagement(workspace.role),
              execute: (command) => commands.startTimer({ scope, command }),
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
            return yield* executeCommand({
              schema: StopTimer.Command,
              payload,
              authorizeRequest: () => requireOwnTimeManagement(workspace.role),
              execute: (command) =>
                commands.stopTimer({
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
            return yield* executeCommand({
              schema: CreateTimeEntry.Command,
              payload,
              authorizeRequest: () => requireOwnTimeManagement(workspace.role),
              execute: (command) =>
                commands.createTimeEntry({ scope, command }),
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
            return yield* executeCommand({
              schema: UpdateTimeEntry.Command,
              payload,
              authorizeRequest: () => requireOwnTimeManagement(workspace.role),
              execute: (command) =>
                commands.updateTimeEntry({ scope, command }),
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
            return yield* executeCommand({
              schema: DeleteTimeEntry.Command,
              payload,
              authorizeRequest: () => requireOwnTimeManagement(workspace.role),
              execute: (command) =>
                commands.deleteTimeEntry({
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
