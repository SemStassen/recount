import { assert, describe, it } from "@effect/vitest";
import { ProjectId, WorkspaceId } from "@recount/core";
import type { CreateProject } from "@recount/project";
import { Project, ProjectNotFoundError } from "@recount/project";
import {
  projectCommandsContract,
  projectRepositoryContract,
} from "@recount/project/testing";
import {
  Deferred,
  Effect,
  Fiber,
  Layer,
  Option,
  Ref,
  Result,
  Schema,
  Stream,
  SubscriptionRef,
} from "effect";

import * as ProjectClient from "./project-client-runtime";
import { makeProjectRepository, projectState } from "./project-client-state";
import type { State } from "./project-client-state";

const decode = Schema.decodeUnknownSync;
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000001");
const projectId = decode(ProjectId)("01890f47-7c00-7000-8000-000000000002");
const secondProjectId = decode(ProjectId)(
  "01890f47-7c00-7000-8000-000000000003"
);
const otherWorkspaceId = decode(WorkspaceId)(
  "01890f47-7c00-7000-8000-000000000004"
);
const projectFromCreate = (command: typeof CreateProject.Command.Type) =>
  Project.create({ workspaceId }, command);

const transportLayer = (
  overrides: Partial<ProjectClient.Transport["Service"]> = {}
) =>
  Layer.succeed(
    ProjectClient.Transport,
    ProjectClient.Transport.of({
      createProject: () => Effect.die("Unexpected project create"),
      updateProject: () => Effect.die("Unexpected project update"),
      ...overrides,
    })
  );

describe("project client runtime", () => {
  it.effect("generates an omitted Project ID before transport", () =>
    Effect.gen(function* () {
      const layer = ProjectClient.layer(workspaceId).pipe(
        Layer.provide(
          transportLayer({
            createProject: (command) => {
              assert.isTrue(Schema.is(ProjectId)(command.id));
              return Effect.succeed(projectFromCreate(command));
            },
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* ProjectClient.Runtime;
        const created = yield* client.createProject({ name: "Generated" });

        assert.isTrue(Schema.is(ProjectId)(created.id));
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("predicts immediately and reconciles an accepted result", () =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<boolean>();
      const layer = ProjectClient.layer(workspaceId).pipe(
        Layer.provide(
          transportLayer({
            createProject: (command) =>
              Deferred.await(gate).pipe(Effect.as(projectFromCreate(command))),
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* ProjectClient.Runtime;
        const fiber = yield* Effect.forkChild(
          client.createProject({ id: projectId, name: "Optimistic" })
        );
        yield* Effect.yieldNow;

        const optimistic = yield* client.projects;
        assert.strictEqual(optimistic[0]?.name, "Optimistic");

        yield* Deferred.succeed(gate, true);
        const authoritative = yield* Fiber.join(fiber);
        assert.strictEqual(authoritative.id, projectId);
        assert.strictEqual((yield* client.projects)[0]?.name, "Optimistic");
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("publishes optimistic state changes", () =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<boolean>();
      const layer = ProjectClient.layer(workspaceId).pipe(
        Layer.provide(
          transportLayer({
            createProject: (command) =>
              Deferred.await(gate).pipe(Effect.as(projectFromCreate(command))),
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* ProjectClient.Runtime;
        const observed = yield* client.changes.pipe(
          Stream.filter((projects) => projects[0]?.name === "Observed"),
          Stream.runHead,
          Effect.forkChild
        );
        const request = yield* client
          .createProject({ id: projectId, name: "Observed" })
          .pipe(Effect.forkChild);

        const optimistic = yield* Fiber.join(observed);
        assert.isTrue(Option.isSome(optimistic));
        if (Option.isSome(optimistic)) {
          assert.strictEqual(optimistic.value[0]?.name, "Observed");
        }

        yield* Deferred.succeed(gate, true);
        yield* Fiber.join(request);
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("rejects malformed input before prediction or transport", () =>
    Effect.gen(function* () {
      const layer = ProjectClient.layer(workspaceId).pipe(
        Layer.provide(transportLayer())
      );

      return yield* Effect.gen(function* () {
        const client = yield* ProjectClient.Runtime;
        const result = yield* client
          .createProject({ name: "   " })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.isTrue(Schema.isSchemaError(result.failure));
        }
        assert.deepStrictEqual(yield* client.projects, []);
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("uses the Workspace captured by the client runtime", () => {
    const layer = ProjectClient.layer(workspaceId).pipe(
      Layer.provide(
        transportLayer({
          createProject: (command) =>
            Effect.succeed(projectFromCreate(command)),
        })
      )
    );

    return Effect.gen(function* () {
      const client = yield* ProjectClient.Runtime;
      const created = yield* client.createProject({
        projectId,
        name: "Scoped",
      });

      assert.strictEqual(created.workspaceId, workspaceId);
    }).pipe(Effect.provide(layer));
  });

  it.effect("rolls back a prediction after an authoritative not-found", () =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<boolean>();
      const staleProject = decode(Project.Schema)({
        id: projectId,
        workspaceId,
        name: "Authoritative",
        isBillable: false,
      });
      const layer = ProjectClient.layer(workspaceId, [staleProject]).pipe(
        Layer.provide(
          transportLayer({
            updateProject: () =>
              Deferred.await(gate).pipe(
                Effect.andThen(
                  Effect.fail(new ProjectNotFoundError({ projectId }))
                )
              ),
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* ProjectClient.Runtime;
        const fiber = yield* Effect.forkChild(
          client.updateProject({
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
    const foreignProject = decode(Project.Schema)({
      id: projectId,
      workspaceId: otherWorkspaceId,
      name: "Foreign",
      isBillable: false,
    });
    const layer = ProjectClient.layer(workspaceId, [foreignProject]).pipe(
      Layer.provide(transportLayer())
    );

    return Effect.gen(function* () {
      const client = yield* ProjectClient.Runtime;
      assert.deepStrictEqual(yield* client.projects, []);
    }).pipe(Effect.provide(layer));
  });

  it.effect("transports an empty update", () => {
    const initial = decode(Project.Schema)({
      id: projectId,
      workspaceId,
      name: "Initial",
      isBillable: false,
    });
    const layer = ProjectClient.layer(workspaceId, [initial]).pipe(
      Layer.provide(
        transportLayer({
          updateProject: () => Effect.succeed(initial),
        })
      )
    );

    return Effect.gen(function* () {
      const client = yield* ProjectClient.Runtime;
      assert.strictEqual(
        yield* client.updateProject({ projectId, patch: {} }),
        initial
      );
      assert.deepStrictEqual(yield* client.projects, [initial]);
    }).pipe(Effect.provide(layer));
  });

  it.effect("rejects an authoritative response from another scope", () => {
    const foreignProject = decode(Project.Schema)({
      id: projectId,
      workspaceId: otherWorkspaceId,
      name: "Foreign",
      isBillable: false,
    });
    const layer = ProjectClient.layer(workspaceId).pipe(
      Layer.provide(
        transportLayer({
          createProject: () => Effect.succeed(foreignProject),
        })
      )
    );

    return Effect.gen(function* () {
      const client = yield* ProjectClient.Runtime;
      const result = yield* client
        .createProject({ id: projectId, name: "Local" })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.strictEqual(
          result.failure._tag,
          "project/ProjectTransportError"
        );
      }
      assert.deepStrictEqual(yield* client.projects, []);
    }).pipe(Effect.provide(layer));
  });

  it.effect("rejects a malformed authoritative response", () => {
    const malformedProject: Project.Type = {
      id: projectId,
      workspaceId,
      name: "   ",
      isBillable: false,
    };
    const layer = ProjectClient.layer(workspaceId).pipe(
      Layer.provide(
        transportLayer({
          createProject: () => Effect.succeed(malformedProject),
        })
      )
    );

    return Effect.gen(function* () {
      const client = yield* ProjectClient.Runtime;
      const result = yield* client
        .createProject({ id: projectId, name: "Local" })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.strictEqual(
          result.failure._tag,
          "project/ProjectTransportError"
        );
      }
      assert.deepStrictEqual(yield* client.projects, []);
    }).pipe(Effect.provide(layer));
  });

  it.effect("predicts immediately while serializing delivery", () =>
    Effect.gen(function* () {
      const gate = yield* Deferred.make<boolean>();
      const delivered = yield* Ref.make<ReadonlyArray<Project.Type["id"]>>([]);
      const layer = ProjectClient.layer(workspaceId).pipe(
        Layer.provide(
          transportLayer({
            createProject: (command) =>
              Ref.update(delivered, (projectIds) => [
                ...projectIds,
                command.id,
              ]).pipe(
                Effect.andThen(Deferred.await(gate)),
                Effect.as(projectFromCreate(command))
              ),
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* ProjectClient.Runtime;
        const first = yield* Effect.forkChild(
          client.createProject({
            id: projectId,
            name: "First",
          })
        );
        yield* Effect.yieldNow;
        const second = yield* Effect.forkChild(
          client.createProject({
            id: secondProjectId,
            name: "Second",
          })
        );
        yield* Effect.yieldNow;

        assert.deepStrictEqual(
          (yield* client.projects).map((project) => project.id),
          [projectId, secondProjectId]
        );
        assert.deepStrictEqual(yield* Ref.get(delivered), [projectId]);

        yield* Fiber.interrupt(second);
        assert.deepStrictEqual(
          (yield* client.projects).map((project) => project.id),
          [projectId]
        );

        yield* Deferred.succeed(gate, true);
        yield* Fiber.join(first);
        assert.deepStrictEqual(yield* Ref.get(delivered), [projectId]);
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("rolls back provisional state after a delivery failure", () => {
    const layer = ProjectClient.layer(workspaceId).pipe(
      Layer.provide(
        transportLayer({
          createProject: () =>
            Effect.fail(new ProjectClient.TransportError({ cause: "offline" })),
        })
      )
    );

    return Effect.gen(function* () {
      const client = yield* ProjectClient.Runtime;
      const result = yield* client
        .createProject({ id: projectId, name: "Pending delivery" })
        .pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
      assert.deepStrictEqual(yield* client.projects, []);
    }).pipe(Effect.provide(layer));
  });

  it.effect("correlates each update with its authoritative result", () =>
    Effect.gen(function* () {
      const firstGate = yield* Deferred.make<boolean>();
      const initial = decode(Project.Schema)({
        id: projectId,
        workspaceId,
        name: "Initial",
        isBillable: false,
      });
      const layer = ProjectClient.layer(workspaceId, [initial]).pipe(
        Layer.provide(
          transportLayer({
            updateProject: (command) =>
              command.patch.name === "First"
                ? Deferred.await(firstGate).pipe(
                    Effect.as(
                      decode(Project.Schema)({
                        id: initial.id,
                        workspaceId: initial.workspaceId,
                        name: "First authoritative",
                        isBillable: initial.isBillable,
                      })
                    )
                  )
                : Effect.succeed(
                    decode(Project.Schema)({
                      id: initial.id,
                      workspaceId: initial.workspaceId,
                      name: "Second authoritative",
                      isBillable: initial.isBillable,
                    })
                  ),
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* ProjectClient.Runtime;
        const first = yield* Effect.forkChild(
          client.updateProject({ projectId, patch: { name: "First" } })
        );
        yield* Effect.yieldNow;
        const second = yield* Effect.forkChild(
          client.updateProject({ projectId, patch: { name: "Second" } })
        );
        yield* Effect.yieldNow;

        assert.strictEqual((yield* client.projects)[0]?.name, "Second");
        yield* Deferred.succeed(firstGate, true);
        assert.strictEqual(
          (yield* Fiber.join(first)).name,
          "First authoritative"
        );
        assert.strictEqual(
          (yield* Fiber.join(second)).name,
          "Second authoritative"
        );
        assert.strictEqual(
          (yield* client.projects)[0]?.name,
          "Second authoritative"
        );
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("delivers when the local replica cannot predict the command", () =>
    Effect.gen(function* () {
      const recovered = decode(Project.Schema)({
        id: projectId,
        workspaceId,
        name: "Recovered",
        isBillable: true,
      });
      const layer = ProjectClient.layer(workspaceId).pipe(
        Layer.provide(
          transportLayer({
            updateProject: () => Effect.succeed(recovered),
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* ProjectClient.Runtime;

        const result = yield* client.updateProject({
          projectId,
          patch: { isBillable: true },
        });

        assert.strictEqual(result, recovered);
        assert.deepStrictEqual(yield* client.projects, [recovered]);
      }).pipe(Effect.provide(layer));
    })
  );

  it.effect("reprojects later predictions after an earlier rejection", () =>
    Effect.gen(function* () {
      const firstGate = yield* Deferred.make<boolean>();
      const initial = decode(Project.Schema)({
        id: projectId,
        workspaceId,
        name: "Initial",
        isBillable: false,
      });
      const recovered = decode(Project.Schema)({
        id: initial.id,
        workspaceId: initial.workspaceId,
        name: initial.name,
        isBillable: true,
      });
      const layer = ProjectClient.layer(workspaceId, [initial]).pipe(
        Layer.provide(
          transportLayer({
            updateProject: (command) =>
              command.patch.name === "Rejected"
                ? Deferred.await(firstGate).pipe(
                    Effect.andThen(
                      Effect.fail(new ProjectNotFoundError({ projectId }))
                    )
                  )
                : Effect.succeed(recovered),
          })
        )
      );

      return yield* Effect.gen(function* () {
        const client = yield* ProjectClient.Runtime;
        const first = yield* Effect.forkChild(
          client.updateProject({ projectId, patch: { name: "Rejected" } })
        );
        yield* Effect.yieldNow;
        const second = yield* Effect.forkChild(
          client.updateProject({ projectId, patch: { isBillable: true } })
        );
        yield* Effect.yieldNow;

        yield* Deferred.succeed(firstGate, true);
        const firstResult = yield* Fiber.join(first).pipe(Effect.result);
        const secondResult = yield* Fiber.join(second).pipe(Effect.result);
        assert.isTrue(Result.isFailure(firstResult));
        assert.isTrue(Result.isSuccess(secondResult));
        assert.deepStrictEqual(yield* client.projects, [recovered]);
      }).pipe(Effect.provide(layer));
    })
  );
});

const makeContractHarness = (initial: ReadonlyArray<Project.Type>) =>
  Effect.gen(function* () {
    const state = yield* SubscriptionRef.make<State>({
      authoritative: initial,
      pending: [],
    });

    return {
      repository: makeProjectRepository(state, 0),
      projects: SubscriptionRef.get(state).pipe(Effect.map(projectState)),
    };
  });

projectRepositoryContract("client optimistic adapter", makeContractHarness);
projectCommandsContract("client optimistic adapter", makeContractHarness);
