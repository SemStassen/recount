import { describe, expect, it } from "@effect/vitest";
import { Database, workspaceMembersTable } from "@recount/db";
import {
  WorkspaceMemberOperations,
  WorkspaceMemberPatch,
  WorkspaceMemberNotFoundError,
  WorkspaceMemberUsername,
} from "@recount/domain/workspace-member";
import { WorkspaceMemberRepository } from "@recount/domain/workspace-member/ports";
import { eq } from "drizzle-orm";
import { Effect, Schema } from "effect";

import { WorkspaceMemberQueries } from "../../src/capabilities/workspace-member/workspace-member-queries.ts";
import { WorkspaceMemberRepositoryPgLayer } from "../../src/capabilities/workspace-member/workspace-member-repository.pg.ts";
import { makeUserFixture, givenUser } from "../fixtures/user.ts";
import {
  makeWorkspaceMemberFixture,
  givenWorkspaceMember,
} from "../fixtures/workspace-member.ts";
import { makeWorkspaceFixture, givenWorkspace } from "../fixtures/workspace.ts";
import { makeRuntimeTestHarness } from "../harness/runtime.ts";

describe("updating one's own Workspace membership", () => {
  it.effect("updates self while preserving Workspace isolation", () => {
    const workspace = makeWorkspaceFixture();
    const otherWorkspace = makeWorkspaceFixture();
    const user = makeUserFixture();

    const peerUser = makeUserFixture();
    const member = makeWorkspaceMemberFixture({ user, username: "Original" });

    const peer = makeWorkspaceMemberFixture({
      user: peerUser,
      username: "Peer",
    });

    const other = makeWorkspaceMemberFixture({ user, username: "Other" });

    const harness = makeRuntimeTestHarness({
      given: [
        givenWorkspace(workspace),
        givenWorkspace(otherWorkspace),
        givenUser(user),
        givenUser(peerUser),
        givenWorkspaceMember({ workspace, member }),
        givenWorkspaceMember({ workspace, member: peer }),
        givenWorkspaceMember({ workspace: otherWorkspace, member: other }),
      ],
    });

    return Effect.gen(function* () {
      const workspaceMemberOperations = yield* WorkspaceMemberOperations;
      const workspaceMemberQueries = yield* WorkspaceMemberQueries;
      const workspaceMemberRepository = yield* WorkspaceMemberRepository;
      const database = yield* Database;

      const patch = yield* Schema.decodeEffect(WorkspaceMemberPatch)({
        username: "  Renamed  ",
      });

      const updated = yield* workspaceMemberOperations.updateSelf(patch);
      expect(updated).toMatchObject({
        id: member.id,
        username: "Renamed",
        role: "member",
        userId: user.id,
      });
      expect(yield* workspaceMemberQueries.getById(member.id)).toMatchObject(
        updated
      );
      expect(yield* workspaceMemberQueries.getById(peer.id)).toMatchObject({
        username: "Peer",
      });
      expect(
        yield* workspaceMemberOperations.updateSelf(
          WorkspaceMemberPatch.make({})
        )
      ).toStrictEqual(updated);

      const queryError = yield* workspaceMemberQueries
        .getById(other.id)
        .pipe(Effect.flip);

      const readError = yield* workspaceMemberRepository
        .getById(other.id)
        .pipe(Effect.flip);

      const updateError = yield* workspaceMemberRepository
        .update({
          ...updated,
          id: other.id,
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

      expect(stored.find((row) => row.id === other.id)?.username).toBe("Other");

      // A membership may disappear after middleware resolves the actor.
      yield* database.drizzle
        .delete(workspaceMembersTable)
        .where(eq(workspaceMembersTable.id, member.id))
        .execute();
      expect(
        yield* workspaceMemberQueries.getById(member.id).pipe(Effect.flip)
      ).toBeInstanceOf(WorkspaceMemberNotFoundError);
      expect(
        yield* workspaceMemberOperations.updateSelf(patch).pipe(Effect.flip)
      ).toBeInstanceOf(WorkspaceMemberNotFoundError);
    }).pipe(
      // The repository is checked directly as well as through the operations.
      Effect.provide(WorkspaceMemberRepositoryPgLayer),
      harness.asMember(member),
      Effect.provide(harness.layer)
    );
  });
});
