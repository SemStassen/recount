import { assert, describe, it } from "@effect/vitest";
import { ProjectId, WorkspaceId } from "@recount/core";
import { Effect, Option, Result, Schema } from "effect";

import {
  applyProjectResult,
  decideProjectCommand,
  ProjectEmptyPatch,
  ProjectNotFound,
} from "./project.decision";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000001");
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000002");

describe("project decisions", () => {
  it.effect("returns the resulting project state for CRUD commands", () =>
    Effect.gen(function* () {
      const create = {
        _tag: "project/Create",
        projectId,
        name: "Internal",
      } as const;
      const created = yield* decideProjectCommand(
        create,
        workspaceId,
        Option.none()
      );
      const project = Option.getOrThrow(created);

      assert.strictEqual(project.id, projectId);
      assert.strictEqual(project.workspaceId, workspaceId);
      assert.strictEqual(project.name, "Internal");
      assert.isFalse(project.isBillable);

      const update = {
        _tag: "project/Update",
        projectId,
        patch: { isBillable: true, name: "Client work" },
      } as const;
      const updated = yield* decideProjectCommand(
        update,
        workspaceId,
        Option.some(project)
      );
      const updatedProject = Option.getOrThrow(updated);

      assert.strictEqual(updatedProject.name, "Client work");
      assert.isTrue(updatedProject.isBillable);

      const remove = { _tag: "project/Delete", projectId } as const;
      const deleted = yield* decideProjectCommand(
        remove,
        workspaceId,
        Option.some(updatedProject)
      );

      assert.isTrue(Option.isNone(deleted));
      assert.deepStrictEqual(
        applyProjectResult([updatedProject], workspaceId, remove, deleted),
        []
      );
    })
  );

  it.effect("fails for missing projects and empty updates", () =>
    Effect.gen(function* () {
      const missing = yield* decideProjectCommand(
        {
          _tag: "project/Update",
          projectId,
          patch: { name: "Missing" },
        },
        workspaceId,
        Option.none()
      ).pipe(Effect.result);

      assert.isTrue(Result.isFailure(missing));
      if (Result.isFailure(missing)) {
        assert.instanceOf(missing.failure, ProjectNotFound);
      }

      const project = Option.getOrThrow(
        yield* decideProjectCommand(
          {
            _tag: "project/Create",
            projectId,
            name: "Valid",
          },
          workspaceId,
          Option.none()
        )
      );
      const invalid = yield* decideProjectCommand(
        {
          _tag: "project/Update",
          projectId,
          patch: {},
        },
        workspaceId,
        Option.some(project)
      ).pipe(Effect.result);

      assert.isTrue(Result.isFailure(invalid));
      if (Result.isFailure(invalid)) {
        assert.instanceOf(invalid.failure, ProjectEmptyPatch);
      }
    })
  );

  it.effect("uses the supplied workspace scope instead of command input", () =>
    Effect.gen(function* () {
      const otherWorkspaceId = decode(WorkspaceId)(
        "01890f47-7c00-7000-8000-000000000004"
      );
      const project = Option.getOrThrow(
        yield* decideProjectCommand(
          {
            _tag: "project/Create",
            projectId,
            name: "Scoped",
          },
          otherWorkspaceId,
          Option.none()
        )
      );

      assert.strictEqual(project.workspaceId, otherWorkspaceId);
    })
  );
});
