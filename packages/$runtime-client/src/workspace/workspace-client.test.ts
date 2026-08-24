import { assert, describe, it } from "@effect/vitest";
import {
  ProjectId,
  TimeRecordId,
  WorkspaceId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { ProjectAlreadyExistsError, createProject } from "@recount/project";
import { startTimer } from "@recount/time-tracking";
import { Deferred, Effect, Fiber, Layer, Ref, Result, Schema } from "effect";

import { WorkspaceClient } from "../index.ts";
import { ProjectTransport } from "../project/project-client-runtime.ts";
import { TimeTrackingTransport } from "../time-tracking/time-tracking-client-runtime.ts";

const workspaceId = Schema.decodeUnknownSync(WorkspaceId)(
  "01890f47-7c00-7000-8000-000000000001"
);
const workspaceMemberId = Schema.decodeUnknownSync(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-000000000002"
);

const unexpectedProjectTransport = ProjectTransport.of({
  createProject: () => Effect.die("Unexpected Project creation"),
  updateProject: () => Effect.die("Unexpected Project update"),
});

const unexpectedTimeTrackingTransport = TimeTrackingTransport.of({
  startTimer: () => Effect.die("Unexpected Timer start"),
  stopTimer: () => Effect.die("Unexpected Timer stop"),
  createTimeEntry: () => Effect.die("Unexpected Time Entry creation"),
  updateTimeEntry: () => Effect.die("Unexpected Time Entry update"),
  deleteTimeEntry: () => Effect.die("Unexpected Time Entry deletion"),
});

describe("WorkspaceClient mutations", () => {
  it.effect("owns generated identity even for an untyped caller", () =>
    Effect.gen(function* () {
      const suppliedId = Schema.decodeUnknownSync(ProjectId)(
        "01890f47-7c00-7000-8000-000000000099"
      );
      const layer = WorkspaceClient.layer({
        workspaceId,
        workspaceMemberId,
      }).pipe(
        Layer.provide(
          Layer.mergeAll(
            Layer.succeed(
              ProjectTransport,
              ProjectTransport.of({
                ...unexpectedProjectTransport,
                createProject: (command) =>
                  Effect.succeed(createProject({ workspaceId }, command)),
              })
            ),
            Layer.succeed(
              TimeTrackingTransport,
              unexpectedTimeTrackingTransport
            )
          )
        )
      );

      yield* Effect.gen(function* () {
        const client = yield* WorkspaceClient.WorkspaceClient;
        // Simulate an untyped external caller smuggling an identity: the
        // client owns generated identity and must ignore it.
        const untypedInput: unknown = { id: suppliedId, name: "Runtime owned" };
        const mutation = yield* client.projects.create(
          /* oxlint-disable-next-line typescript/no-unsafe-type-assertion -- simulate an untyped external caller */
          untypedInput as Parameters<typeof client.projects.create>[0]
        );
        const project = yield* mutation.result;

        assert.notStrictEqual(mutation.entityId, suppliedId);
        assert.strictEqual(project.id, mutation.entityId);
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect(
    "materializes entity IDs and serializes dependent mutations across capabilities",
    () =>
      Effect.gen(function* () {
        const projectGate = yield* Deferred.make<boolean>();
        const deliveries = yield* Ref.make<ReadonlyArray<string>>([]);

        const layer = WorkspaceClient.layer({
          workspaceId,
          workspaceMemberId,
        }).pipe(
          Layer.provide(
            Layer.mergeAll(
              Layer.succeed(
                ProjectTransport,
                ProjectTransport.of({
                  ...unexpectedProjectTransport,
                  createProject: (command) =>
                    Ref.update(deliveries, (current) => [
                      ...current,
                      "project",
                    ]).pipe(
                      Effect.andThen(Deferred.await(projectGate)),
                      Effect.as(createProject({ workspaceId }, command))
                    ),
                })
              ),
              Layer.succeed(
                TimeTrackingTransport,
                TimeTrackingTransport.of({
                  ...unexpectedTimeTrackingTransport,
                  startTimer: (command) =>
                    Ref.update(deliveries, (current) => [
                      ...current,
                      "timer",
                    ]).pipe(
                      Effect.as(
                        startTimer({ workspaceId, workspaceMemberId }, command)
                      )
                    ),
                })
              )
            )
          )
        );

        yield* Effect.gen(function* () {
          const client = yield* WorkspaceClient.WorkspaceClient;
          const projectMutation = yield* client.projects.create({
            name: "Recount",
          });
          const timerMutation = yield* client.timer.start({
            projectId: projectMutation.entityId,
          });

          assert.isTrue(Schema.is(ProjectId)(projectMutation.entityId));
          assert.isTrue(Schema.is(TimeRecordId)(timerMutation.entityId));

          yield* Effect.yieldNow;
          assert.deepStrictEqual(yield* Ref.get(deliveries), ["project"]);

          yield* Deferred.succeed(projectGate, true);

          const project = yield* projectMutation.result;
          const timer = yield* timerMutation.result;

          assert.strictEqual(project.id, projectMutation.entityId);
          assert.strictEqual(timer.id, timerMutation.entityId);
          assert.strictEqual(timer.projectId, projectMutation.entityId);
          assert.deepStrictEqual(yield* Ref.get(deliveries), [
            "project",
            "timer",
          ]);
        }).pipe(Effect.provide(layer));
      })
  );

  it.effect("continues delivering after an earlier mutation is rejected", () =>
    Effect.gen(function* () {
      const deliveries = yield* Ref.make<ReadonlyArray<string>>([]);
      const layer = WorkspaceClient.layer({
        workspaceId,
        workspaceMemberId,
      }).pipe(
        Layer.provide(
          Layer.mergeAll(
            Layer.succeed(
              ProjectTransport,
              ProjectTransport.of({
                ...unexpectedProjectTransport,
                createProject: (command) =>
                  Ref.update(deliveries, (current) => [
                    ...current,
                    "project",
                  ]).pipe(
                    Effect.andThen(
                      Effect.fail(
                        new ProjectAlreadyExistsError({
                          projectId: command.id,
                        })
                      )
                    )
                  ),
              })
            ),
            Layer.succeed(
              TimeTrackingTransport,
              TimeTrackingTransport.of({
                ...unexpectedTimeTrackingTransport,
                startTimer: (command) =>
                  Ref.update(deliveries, (current) => [
                    ...current,
                    "timer",
                  ]).pipe(
                    Effect.as(
                      startTimer({ workspaceId, workspaceMemberId }, command)
                    )
                  ),
              })
            )
          )
        )
      );

      yield* Effect.gen(function* () {
        const client = yield* WorkspaceClient.WorkspaceClient;
        const projectMutation = yield* client.projects.create({
          name: "Rejected",
        });
        const timerMutation = yield* client.timer.start({
          projectId: projectMutation.entityId,
        });

        const projectResult = yield* projectMutation.result.pipe(Effect.result);
        const timer = yield* timerMutation.result;

        assert.isTrue(Result.isFailure(projectResult));
        assert.strictEqual(timer.projectId, projectMutation.entityId);
        assert.deepStrictEqual(yield* Ref.get(deliveries), [
          "project",
          "timer",
        ]);
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect(
    "keeps delivery alive when a result waiter is interrupted and shares completion",
    () =>
      Effect.gen(function* () {
        const gate = yield* Deferred.make<boolean>();
        const layer = WorkspaceClient.layer({
          workspaceId,
          workspaceMemberId,
        }).pipe(
          Layer.provide(
            Layer.mergeAll(
              Layer.succeed(
                ProjectTransport,
                ProjectTransport.of({
                  ...unexpectedProjectTransport,
                  createProject: (command) =>
                    Deferred.await(gate).pipe(
                      Effect.as(createProject({ workspaceId }, command))
                    ),
                })
              ),
              Layer.succeed(
                TimeTrackingTransport,
                unexpectedTimeTrackingTransport
              )
            )
          )
        );

        yield* Effect.gen(function* () {
          const client = yield* WorkspaceClient.WorkspaceClient;
          const mutation = yield* client.projects.create({
            name: "Survives navigation",
          });
          const waiter = yield* mutation.result.pipe(Effect.forkChild);

          yield* Fiber.interrupt(waiter);
          yield* Deferred.succeed(gate, true);

          const first = yield* mutation.result;
          const second = yield* mutation.result;

          assert.strictEqual(first, second);
          assert.strictEqual(first.id, mutation.entityId);
        }).pipe(Effect.provide(layer));
      })
  );
});
