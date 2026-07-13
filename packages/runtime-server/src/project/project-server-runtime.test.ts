import { assert, describe, it } from "@effect/vitest";
import { ProjectId, WorkspaceId } from "@recount/core";
import { Project, ProjectNotFound } from "@recount/project";
import { Effect, Layer, Option, Result, Schema } from "effect";

import {
  hardcodedProjectAuthorizerLayer,
  inMemoryProjectRepositoryLayer,
  ProjectServerRuntime,
  projectServerRuntimeLayer,
} from "./project-server-runtime";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000001");
const otherWorkspaceId = decode(WorkspaceId)(
  "01890f47-7c00-7000-8000-000000000002"
);
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000003");

const makeProject = (input: {
  readonly workspaceId: typeof WorkspaceId.Type;
  readonly projectId: typeof ProjectId.Type;
  readonly name: string;
}) =>
  Project.entity.make({
    id: input.projectId,
    workspaceId: input.workspaceId,
    name: input.name,
    isBillable: false,
  });

const runtimeLayer = (
  initialProjects = [] as ReadonlyArray<typeof Project.entity.Type>
) =>
  projectServerRuntimeLayer.pipe(
    Layer.provide(
      Layer.mergeAll(
        hardcodedProjectAuthorizerLayer(workspaceId),
        inMemoryProjectRepositoryLayer(initialProjects)
      )
    )
  );

describe("project server runtime", () => {
  it.effect("runs CRUD authoritatively behind one scoped interface", () =>
    Effect.gen(function* () {
      const runtime = yield* ProjectServerRuntime;
      const created = yield* runtime.execute({
        _tag: "project/Create",
        projectId,
        name: "Internal",
      });
      const updated = yield* runtime.execute({
        _tag: "project/Update",
        projectId,
        patch: { name: "Client work", isBillable: true },
      });

      assert.isTrue(Option.isSome(created));
      assert.isTrue(Option.isSome(updated));

      const projects = yield* runtime.list;
      assert.strictEqual(projects.length, 1);
      assert.strictEqual(projects[0]?.name, "Client work");
      assert.isTrue(projects[0]?.isBillable);

      yield* runtime.execute({ _tag: "project/Delete", projectId });
      assert.deepStrictEqual(yield* runtime.list, []);
    }).pipe(Effect.provide(runtimeLayer()))
  );

  it.effect("cannot read or mutate projects outside its scope", () => {
    const otherProject = makeProject({
      workspaceId: otherWorkspaceId,
      projectId,
      name: "Other workspace",
    });

    return Effect.gen(function* () {
      const runtime = yield* ProjectServerRuntime;

      assert.deepStrictEqual(yield* runtime.list, []);
      const result = yield* runtime
        .execute({
          _tag: "project/Delete",
          projectId,
        })
        .pipe(Effect.result);
      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.instanceOf(result.failure, ProjectNotFound);
      }
    }).pipe(Effect.provide(runtimeLayer([otherProject])));
  });
});
