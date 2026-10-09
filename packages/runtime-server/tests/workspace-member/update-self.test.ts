import { expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import { pgliteDatabaseLayer } from "@recount/db/tests/harness/pglite";
import {
  WorkspaceMemberOperations,
  WorkspaceMemberPatch,
  WorkspaceMemberNotFoundError,
  WorkspaceMemberUsername,
} from "@recount/modules/workspace-member";
import { WorkspaceMemberRepository } from "@recount/modules/workspace-member/composition";
import { eq } from "drizzle-orm";
import { Effect, Layer, Schema } from "effect";

import { WorkspaceMemberQueries } from "../../src/modules/workspace-member/workspace-member-queries.ts";
import { WorkspaceMemberRepositoryLayer } from "../../src/modules/workspace-member/workspace-member-repository.ts";
import {
  makeUserFixture,
  makeWorkspaceFixture,
  makeWorkspaceMemberFixture,
} from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

it.effect("updates self while preserving Workspace isolation", () => {
  const workspace = makeWorkspaceFixture();
  const otherWorkspace = makeWorkspaceFixture();
  const user = makeUserFixture();

  const member = makeWorkspaceMemberFixture({
    workspace,
    user,
    username: "Original",
  });

  const peer = makeWorkspaceMemberFixture({
    workspace,
    user: makeUserFixture(),
    username: "Peer",
  });

  const other = makeWorkspaceMemberFixture({
    workspace: otherWorkspace,
    user,
    username: "Other",
  });

  const harness = makeRuntimeTestHarness({
    database: pgliteDatabaseLayer,
    workspaces: [
      { workspace, members: [member, peer] },
      { workspace: otherWorkspace, members: [other] },
    ],
    services: Layer.mergeAll(
      WorkspaceMemberQueries.layer,
      WorkspaceMemberOperations.layer.pipe(
        Layer.provideMerge(WorkspaceMemberRepositoryLayer)
      )
    ),
  });

  return Effect.gen(function* () {
    const operations = yield* WorkspaceMemberOperations;
    const queries = yield* WorkspaceMemberQueries;
    const repository = yield* WorkspaceMemberRepository;
    const database = yield* Database;

    const patch = yield* Schema.decodeEffect(WorkspaceMemberPatch)({
      username: "  Renamed  ",
    });

    const updated = yield* operations.updateSelf(patch);
    expect(updated).toMatchObject({
      id: member.member.id,
      username: "Renamed",
      role: "member",
      userId: user.id,
    });
    expect(yield* queries.get(member.member.id)).toMatchObject(updated);
    expect(yield* queries.get(peer.member.id)).toMatchObject({
      username: "Peer",
    });
    expect(
      yield* operations.updateSelf(WorkspaceMemberPatch.make({}))
    ).toStrictEqual(updated);

    const queryError = yield* queries.get(other.member.id).pipe(Effect.flip);
    const readError = yield* repository.get(other.member.id).pipe(Effect.flip);

    const updateError = yield* repository
      .update({
        ...updated,
        id: other.member.id,
        username: WorkspaceMemberUsername.make("Blocked"),
      })
      .pipe(Effect.flip);

    for (const error of [queryError, readError, updateError]) {
      expect(error).toBeInstanceOf(WorkspaceMemberNotFoundError);
    }

    const stored = yield* database.drizzle
      .select()
      .from(workspaceMembersTable)
      .execute();

    expect(stored.find((row) => row.id === other.member.id)?.username).toBe(
      "Other"
    );

    // A membership may disappear after middleware resolves the actor.
    yield* database.drizzle
      .delete(workspaceMembersTable)
      .where(eq(workspaceMembersTable.id, member.member.id))
      .execute();
    expect(
      yield* queries.get(member.member.id).pipe(Effect.flip)
    ).toBeInstanceOf(WorkspaceMemberNotFoundError);
    expect(
      yield* operations.updateSelf(patch).pipe(Effect.flip)
    ).toBeInstanceOf(WorkspaceMemberNotFoundError);
  }).pipe(harness.as(member), Effect.provide(harness.layer));
});

it.effect("rejects empty and whitespace-only usernames", () =>
  Effect.gen(function* () {
    for (const username of ["", "   "]) {
      const error = yield* Schema.decodeEffect(WorkspaceMemberPatch)({
        username,
      }).pipe(Effect.flip);

      expect(error._tag).toBe("SchemaError");
    }
  })
);
