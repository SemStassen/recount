import { assert, describe, it } from "@effect/vitest";
import { ProjectId, WorkspaceId } from "@recount/core";
import {
  decideProjectCommand,
  Project,
  ProjectNotFound,
} from "@recount/project";
import { Deferred, Effect, Fiber, Layer, Option, Result, Schema } from "effect";

import {
  ProjectClientRuntime,
  ProjectCommandTransport,
  projectClientRuntimeLayer,
} from "./project-client-runtime";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000001");
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000002");
const secondProjectId = decode(ProjectId)(
  "01890f47-7c00-7000-8000-000000000003"
);
const otherWorkspaceId = decode(WorkspaceId)(
  "01890f47-7c00-7000-8000-000000000004"
);

const transportLayer = (
  execute: ProjectCommandTransport["Service"]["execute"]
) =>
  Layer.succeed(
    ProjectCommandTransport,
    ProjectCommandTransport.of({ execute })
  );

describe("project client runtime", () => {
  it.effect("predicts immediately and reconciles an accepted result", () =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<boolean>();
      const command = {
        _tag: "project/Create",
        projectId,
        name: "Optimistic",
      } as const;
      const layer = projectClientRuntimeLayer(workspaceId).pipe(
        Layer.provide(
          transportLayer(() =>
            Deferred.await(gate).pipe(
              Effect.andThen(
                decideProjectCommand(command, workspaceId, Option.none())
              )
            )
          )
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* ProjectClientRuntime;
        const fiber = yield* Effect.forkChild(client.dispatch(command));
        yield* Effect.yieldNow;

        const optimistic = yield* client.projects;
        assert.strictEqual(optimistic[0]?.name, "Optimistic");

        yield* Deferred.succeed(gate, true);
        const authoritative = yield* Fiber.join(fiber);
        assert.isTrue(Option.isSome(authoritative));
        assert.strictEqual((yield* client.projects)[0]?.name, "Optimistic");
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("removes stale state after an authoritative not-found", () =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<boolean>();
      const staleProject = Project.entity.make({
        id: projectId,
        workspaceId,
        name: "Authoritative",
        isBillable: false,
      });
      const layer = projectClientRuntimeLayer(workspaceId, [staleProject]).pipe(
        Layer.provide(
          transportLayer(() =>
            Deferred.await(gate).pipe(
              Effect.andThen(Effect.fail(new ProjectNotFound({ projectId })))
            )
          )
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* ProjectClientRuntime;
        const fiber = yield* Effect.forkChild(
          client.dispatch({
            _tag: "project/Update",
            projectId,
            patch: { name: "Predicted" },
          })
        );
        yield* Effect.yieldNow;

        assert.strictEqual((yield* client.projects)[0]?.name, "Predicted");
        yield* Deferred.succeed(gate, true);
        const result = yield* Fiber.join(fiber).pipe(Effect.result);
        assert.isTrue(Result.isFailure(result));
        assert.deepStrictEqual(yield* client.projects, []);
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("does not expose seed data from another workspace", () => {
    const foreignProject = Project.entity.make({
      id: projectId,
      workspaceId: otherWorkspaceId,
      name: "Foreign",
      isBillable: false,
    });
    const layer = projectClientRuntimeLayer(workspaceId, [foreignProject]).pipe(
      Layer.provide(
        transportLayer(() => Effect.die("Transport is not used by this test"))
      )
    );

    return Effect.gen(function* () {
      const client = yield* ProjectClientRuntime;
      assert.deepStrictEqual(yield* client.projects, []);
    }).pipe(Effect.provide(layer));
  });

  it.effect("removes pending state when dispatch is interrupted", () =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<boolean>();
      const layer = projectClientRuntimeLayer(workspaceId).pipe(
        Layer.provide(
          transportLayer((command) =>
            Deferred.await(gate).pipe(
              Effect.andThen(
                decideProjectCommand(command, workspaceId, Option.none())
              )
            )
          )
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* ProjectClientRuntime;
        const first = yield* Effect.forkChild(
          client.dispatch({
            _tag: "project/Create",
            projectId,
            name: "First",
          })
        );
        yield* Effect.yieldNow;
        const second = yield* Effect.forkChild(
          client.dispatch({
            _tag: "project/Create",
            projectId: secondProjectId,
            name: "Second",
          })
        );
        yield* Effect.yieldNow;

        assert.deepStrictEqual(
          (yield* client.projects).map((project) => project.id),
          [projectId, secondProjectId]
        );

        yield* Fiber.interrupt(second);
        assert.deepStrictEqual(
          (yield* client.projects).map((project) => project.id),
          [projectId]
        );

        yield* Deferred.succeed(gate, true);
        yield* Fiber.join(first);
      }).pipe(Effect.provide(layer));
    })
  );
});
