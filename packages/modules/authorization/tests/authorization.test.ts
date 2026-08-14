import { assert, describe, it } from "@effect/vitest";
import {
  Authorization,
  AuthorizationDeniedError,
  Permission,
  Permissions,
} from "@recount/authorization";
import { WorkspaceRole } from "@recount/kernel";
import { Effect, Result, Schema } from "effect";

const projectPermissions = Object.values(Permissions.Project);
const ownTimePermission = Permissions.TimeTracking.ManageOwn;

const requireAs = (role: WorkspaceRole, permission: Permission) =>
  Effect.gen(function* () {
    const authorization = yield* Authorization;
    return yield* authorization.require({ permission, role });
  }).pipe(Effect.provide(Authorization.layer));

describe(Authorization, () => {
  for (const role of ["owner", "admin"] as const) {
    it.effect(`${role} can manage Projects`, () =>
      Effect.forEach(
        projectPermissions,
        (permission) => requireAs(WorkspaceRole.make(role), permission),
        { concurrency: "unbounded", discard: true }
      )
    );
  }

  it.effect("Member can list Projects only", () =>
    Effect.gen(function* () {
      const role = WorkspaceRole.make("member");
      yield* requireAs(role, Permissions.Project.View);

      for (const permission of projectPermissions) {
        if (permission === Permissions.Project.View) {
          continue;
        }

        const result = yield* requireAs(role, permission).pipe(Effect.result);
        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, AuthorizationDeniedError);
          assert.strictEqual(result.failure.permission, permission);
        }
      }
    })
  );

  for (const role of ["owner", "admin", "member"] as const) {
    it.effect(`${role} can manage own Time Records`, () =>
      requireAs(WorkspaceRole.make(role), ownTimePermission)
    );
  }

  it.effect("denies permissions outside the configured capabilities", () =>
    Effect.gen(function* () {
      const permission = Permission.make("time-tracking:manage-others");
      const result = yield* requireAs(
        WorkspaceRole.make("owner"),
        permission
      ).pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
      if (Result.isFailure(result)) {
        assert.strictEqual(result.failure.permission, permission);
      }
    })
  );

  it.effect("rejects permissions outside the resource:operation grammar", () =>
    Effect.gen(function* () {
      const result = yield* Schema.decodeUnknownEffect(Permission)(
        "project"
      ).pipe(Effect.result);

      assert.isTrue(Result.isFailure(result));
    })
  );
});
