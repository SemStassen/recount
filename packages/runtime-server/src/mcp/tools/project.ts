import {
  ArchiveProjectCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  Project,
  UnarchiveProjectCommand,
  UpdateProjectCommand,
} from "@recount/domain/project";
import { ProjectId } from "@recount/kernel";
import { Effect, Schema, Struct } from "effect";
import { Tool } from "effect/ai";

import { ProjectQueries } from "#capabilities/project";

import {
  dispatchSyncCommand,
  IdempotencyKeyParameter,
} from "../mcp-command-dispatch.ts";
import {
  makeMcpToolDefinition,
  makeMcpToolDefinitionFromCommand,
  readAnnotations,
  createAnnotations,
  updateAnnotations,
  destructiveAnnotations,
  deletedSuccess,
} from "../mcp-tool-definition.ts";

export const projectTools = {
  list_projects: makeMcpToolDefinition({
    name: "list_projects",
    title: "List Projects",
    description: "List all Projects in the Workspace.",
    permissions: ["project:read"],
    annotations: readAnnotations,
    parameters: Tool.EmptyParams,
    success: Schema.Struct({ projects: Schema.Array(Project) }),
    run: Effect.fnUntraced(function* () {
      const projectQueries = yield* ProjectQueries;
      const projects = yield* projectQueries.list;

      return {
        projects: projects.map((project) =>
          Struct.omit(project, ["externalProject"])
        ),
      };
    }),
  }),

  get_project: makeMcpToolDefinition({
    name: "get_project",
    title: "Get Project",
    description: "Get a single Project by its projectId.",
    permissions: ["project:read"],
    annotations: readAnnotations,
    parameters: Schema.Struct({ projectId: ProjectId }),
    success: Project,
    run: Effect.fnUntraced(function* ({ projectId }) {
      const projectQueries = yield* ProjectQueries;
      const project = yield* projectQueries.getById(projectId);

      return Struct.omit(project, ["externalProject"]);
    }),
  }),

  create_project: makeMcpToolDefinition({
    name: "create_project",
    title: "Create Project",
    description: "Create a new Project in the Workspace (Admin or Owner).",
    permissions: CreateProjectCommand.access.permissions,
    annotations: createAnnotations,
    parameters: Schema.Struct({
      name: CreateProjectCommand.fields.name,
      clientId: Schema.optionalKey(CreateProjectCommand.fields.clientId),
      isBillable: Schema.optionalKey(CreateProjectCommand.fields.isBillable),
      color: Schema.optionalKey(CreateProjectCommand.fields.color),
      summary: Schema.optionalKey(CreateProjectCommand.fields.summary),
      idempotencyKey: IdempotencyKeyParameter,
    }),
    success: CreateProjectCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* CreateProjectCommand.makeEffect(
        Struct.omit(params, ["idempotencyKey"])
      ).pipe(Effect.orDie);

      return yield* dispatchSyncCommand(
        CreateProjectCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  update_project: makeMcpToolDefinitionFromCommand(UpdateProjectCommand, {
    name: "update_project",
    title: "Update Project",
    description: "Update fields on an existing Project (Admin or Owner).",
    annotations: updateAnnotations,
  }),

  archive_project: makeMcpToolDefinition({
    name: "archive_project",
    title: "Archive Project",
    description:
      "Archive a Project so no new Time Entries can be assigned to it (Admin or Owner).",
    permissions: ArchiveProjectCommand.access.permissions,
    annotations: updateAnnotations,
    parameters: Schema.Struct({
      projectId: ArchiveProjectCommand.fields.projectId,
      idempotencyKey: IdempotencyKeyParameter,
    }),
    success: ArchiveProjectCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* ArchiveProjectCommand.makeEffect({
        projectId: params.projectId,
      }).pipe(Effect.orDie);

      return yield* dispatchSyncCommand(
        ArchiveProjectCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  unarchive_project: makeMcpToolDefinitionFromCommand(UnarchiveProjectCommand, {
    name: "unarchive_project",
    title: "Unarchive Project",
    description: "Unarchive a previously archived Project (Admin or Owner).",
    annotations: updateAnnotations,
  }),

  delete_project: makeMcpToolDefinitionFromCommand(DeleteProjectCommand, {
    name: "delete_project",
    title: "Delete Project",
    description:
      "Permanently delete a Project that has no Time Entries or Spend (Admin or Owner).",
    annotations: destructiveAnnotations,
    mapSuccess: deletedSuccess,
  }),
} as const;
