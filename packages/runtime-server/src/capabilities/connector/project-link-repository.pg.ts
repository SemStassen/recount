import { Database, projectLinksTable } from "@recount/db";
import { ProjectLink } from "@recount/domain/connector";
import { ProjectLinkRepository } from "@recount/domain/connector/ports";
import { ProjectId, WorkspaceActor } from "@recount/kernel";
import { and, eq } from "drizzle-orm";
import { Effect, Layer, Schema, Struct } from "effect";
import { SqlSchema } from "effect/sql";

const ExternalProject = Schema.Struct(
  Struct.omit(ProjectLink.fields, ["projectId"])
);

export const projectLinkRepositoryPgLayer = Layer.effect(
  ProjectLinkRepository,
  Effect.gen(function* () {
    const database = yield* Database;
    const workspaceActor = yield* WorkspaceActor;

    const inWorkspace = eq(
      projectLinksTable.workspaceId,
      workspaceActor.workspaceId
    );

    const findByProjectId = SqlSchema.findOneOption({
      Request: ProjectId,
      Result: ProjectLink,
      execute: (projectId) =>
        database.drizzle
          .select()
          .from(projectLinksTable)
          .where(and(inWorkspace, eq(projectLinksTable.projectId, projectId)))
          .execute(),
    });

    const findByExternalProject = SqlSchema.findOneOption({
      Request: ExternalProject,
      Result: ProjectLink,
      execute: ({ provider, externalScopeId, externalProjectId }) =>
        database.drizzle
          .select()
          .from(projectLinksTable)
          .where(
            and(
              inWorkspace,
              eq(projectLinksTable.provider, provider),
              eq(projectLinksTable.externalScopeId, externalScopeId),
              eq(projectLinksTable.externalProjectId, externalProjectId)
            )
          )
          .execute(),
    });

    const insertProjectLink = SqlSchema.void({
      Request: ProjectLink,
      execute: (projectLink) =>
        database.drizzle
          .insert(projectLinksTable)
          .values({ ...projectLink, workspaceId: workspaceActor.workspaceId })
          .execute(),
    });

    return ProjectLinkRepository.of({
      findByProjectId: (projectId) =>
        findByProjectId(projectId).pipe(Effect.orDie),
      findByExternalProject: (externalProject) =>
        findByExternalProject(externalProject).pipe(Effect.orDie),
      insert: (projectLink) =>
        insertProjectLink(projectLink).pipe(Effect.orDie),
    });
  })
);
