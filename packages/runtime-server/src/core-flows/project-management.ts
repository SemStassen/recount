import { Authorization, Permissions } from "@recount/authorization";
import type { WorkspaceRole } from "@recount/kernel";
import {
  CreateProject,
  ProjectCommands,
  UpdateProject,
} from "@recount/project";
import { Context, Effect, Layer } from "effect";

import { WorkspaceContext } from "../auth/workspace-context";
import { makeCommandExecutor } from "../command-executor";

export class ProjectManagementFlows extends Context.Service<ProjectManagementFlows>()(
  "@recount/runtime-server/ProjectManagementFlows",
  {
    make: Effect.gen(function* () {
      const authorization = yield* Authorization;
      const projectCommands = yield* ProjectCommands;
      const executeCommand = yield* makeCommandExecutor;

      const requireProjectManagement = (role: WorkspaceRole) =>
        authorization.require({
          permission: Permissions.Project.Manage,
          role,
        });

      return {
        createProject: (payload: typeof CreateProject.Command.Encoded) =>
          Effect.gen(function* () {
            const workspace = yield* WorkspaceContext;
            const scope = { workspaceId: workspace.workspace.id };
            return yield* executeCommand({
              schema: CreateProject.Command,
              payload,
              authorizeRequest: () =>
                requireProjectManagement(workspace.workspaceMember.role),
              execute: (command) => projectCommands.create({ scope, command }),
            });
          }),
        updateProject: (payload: typeof UpdateProject.Command.Encoded) =>
          Effect.gen(function* () {
            const workspace = yield* WorkspaceContext;
            const scope = { workspaceId: workspace.workspace.id };
            return yield* executeCommand({
              schema: UpdateProject.Command,
              payload,
              authorizeRequest: () =>
                requireProjectManagement(workspace.workspaceMember.role),
              execute: (command) => projectCommands.update({ scope, command }),
            });
          }),
      } as const;
    }),
  }
) {
  static readonly layer = Layer.effect(
    ProjectManagementFlows,
    ProjectManagementFlows.make
  );
}
