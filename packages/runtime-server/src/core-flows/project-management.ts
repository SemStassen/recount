import { Authorization, Permissions } from "@recount/authorization";
import {
  CreateProject,
  ProjectCommands,
  UpdateProject,
} from "@recount/project";
import { Context, Effect, Layer } from "effect";

import type { WorkspaceContextShape } from "../auth/workspace-context";
import { WorkspaceContext } from "../auth/workspace-context";
import { makeCommandHandler } from "../command-handler";

export class ProjectManagementFlows extends Context.Service<ProjectManagementFlows>()(
  "@recount/runtime-server/ProjectManagementFlows",
  {
    make: Effect.gen(function* () {
      const authorization = yield* Authorization;
      const projectCommands = yield* ProjectCommands;
      const handleCommand = yield* makeCommandHandler;

      const requireManagement = (workspaceContext: WorkspaceContextShape) =>
        authorization.require({
          permission: Permissions.Project.Manage,
          role: workspaceContext.role,
        });

      return {
        createProject: (payload: typeof CreateProject.Command.Encoded) =>
          Effect.gen(function* () {
            const workspaceContext = yield* WorkspaceContext;
            return yield* handleCommand({
              schema: CreateProject.Command,
              payload,
              authorize: () => requireManagement(workspaceContext),
              run: (command) =>
                projectCommands.create({
                  workspaceId: workspaceContext.workspaceId,
                  command,
                }),
            });
          }),
        updateProject: (payload: typeof UpdateProject.Command.Encoded) =>
          Effect.gen(function* () {
            const workspaceContext = yield* WorkspaceContext;
            return yield* handleCommand({
              schema: UpdateProject.Command,
              payload,
              authorize: () => requireManagement(workspaceContext),
              run: (command) =>
                projectCommands.update({
                  workspaceId: workspaceContext.workspaceId,
                  command,
                }),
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
