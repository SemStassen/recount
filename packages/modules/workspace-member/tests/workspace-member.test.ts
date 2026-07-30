import { assert, describe, it } from "@effect/vitest";
import { UserId, WorkspaceId, WorkspaceRole } from "@recount/kernel";
import {
  WorkspaceMember,
  WorkspaceMemberModule,
  WorkspaceMemberRepository,
} from "@recount/workspace-member";
import { Effect, Layer, Schema } from "effect";

const decode = Schema.decodeUnknownSync;
const userId = decode(UserId)("01890f47-7c00-7000-8000-000000000001");
const workspaceId = decode(WorkspaceId)("01890f47-7c00-7000-8000-000000000002");

describe("WorkspaceMember", () => {
  it.effect("retains its User and Workspace ownership", () =>
    Effect.gen(function* () {
      const workspaceMember = yield* WorkspaceMember.create.makeEffect({
        userId,
        workspaceId,
        role: WorkspaceRole.make("Owner"),
        displayName: "Sem",
      });

      assert.strictEqual(workspaceMember.userId, userId);
      assert.strictEqual(workspaceMember.workspaceId, workspaceId);
      assert.strictEqual(workspaceMember.role, "Owner");
    })
  );

  it.effect("constructs the create variant before persistence", () => {
    const layer = WorkspaceMemberModule.layer.pipe(
      Layer.provide(
        Layer.succeed(
          WorkspaceMemberRepository,
          WorkspaceMemberRepository.of({
            insert: (workspaceMember) => Effect.succeed(workspaceMember),
          })
        )
      )
    );

    return Effect.gen(function* () {
      const workspaceMembers = yield* WorkspaceMemberModule;
      const workspaceMember = yield* workspaceMembers.create({
        userId,
        workspaceId,
        role: WorkspaceRole.make("Member"),
        displayName: "Sem",
      });

      assert.isTrue(Schema.is(WorkspaceMember.fields.id)(workspaceMember.id));
      assert.strictEqual(workspaceMember.userId, userId);
      assert.strictEqual(workspaceMember.role, "Member");
    }).pipe(Effect.provide(layer));
  });
});
