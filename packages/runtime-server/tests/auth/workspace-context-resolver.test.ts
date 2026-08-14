import { assert, describe, it } from "@effect/vitest";
import { Database } from "@recount/db";
import {
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Effect, Layer, Result, Schema } from "effect";

import {
  WorkspaceContextResolver,
  WorkspaceAccessDeniedError,
} from "../../src/auth/workspace-context-resolver.ts";

const decode = Schema.decodeUnknownSync;
const userId = decode(UserId)("01890f47-7c00-7000-8000-000000000001");
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000002");
const workspaceMemberId = decode(WorkspaceMemberId)(
  "01890f47-7c00-7000-8000-000000000003"
);

const provideDatabase = (rows: ReadonlyArray<unknown>) =>
  WorkspaceContextResolver.layer.pipe(
    Layer.provide(
      Layer.succeed(
        Database,
        Database.of({
          /* oxlint-disable typescript/no-unsafe-type-assertion */
          drizzle: {
            select: () => ({
              from: () => ({
                innerJoin: () => ({
                  where: () => ({
                    limit: () => ({
                      execute: () => Effect.succeed(rows),
                    }),
                  }),
                }),
              }),
            }),
          } as never,
          pgPool: undefined as never,
          /* oxlint-enable typescript/no-unsafe-type-assertion */
          withTransaction: (effect) => effect,
        })
      )
    )
  );

describe(WorkspaceContextResolver, () => {
  it.effect("resolves the request-start Workspace membership snapshot", () =>
    Effect.gen(function* () {
      const resolver = yield* WorkspaceContextResolver;
      const resolved = yield* resolver.resolve({ userId, workspaceId });

      assert.deepStrictEqual(resolved, {
        workspace: { id: workspaceId },
        workspaceMember: {
          id: workspaceMemberId,
          role: WorkspaceRole.make("member"),
        },
      });
    }).pipe(
      Effect.provide(
        provideDatabase([
          {
            workspaceId,
            workspaceMemberId,
            role: "member",
          },
        ])
      )
    )
  );

  it.effect(
    "does not distinguish a missing Workspace from missing membership",
    () =>
      Effect.gen(function* () {
        const resolver = yield* WorkspaceContextResolver;
        const result = yield* resolver
          .resolve({ userId, workspaceId })
          .pipe(Effect.result);

        assert.isTrue(Result.isFailure(result));
        if (Result.isFailure(result)) {
          assert.instanceOf(result.failure, WorkspaceAccessDeniedError);
        }
      }).pipe(Effect.provide(provideDatabase([])))
  );
});
