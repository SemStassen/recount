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
import { asMember, RuntimeTestLayer } from "../harness/runtime.ts";
import { seedUser } from "../seed/user.ts";
import { seedWorkspaceMember } from "../seed/workspace-member.ts";
import { seedWorkspace } from "../seed/workspace.ts";

describe("updating one's own Workspace membership", () => {
  it.effect("updates self while preserving Workspace isolation", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const otherWorkspace = yield* seedWorkspace();
      const user = yield* seedUser();

      const member = yield* seedWorkspaceMember({
        workspace,
        user,
        username: "Original",
      });

      const peer = yield* seedWorkspaceMember({ workspace, username: "Peer" });

      const other = yield* seedWorkspaceMember({
        workspace: otherWorkspace,
        user,
        username: "Other",
      });

      yield* Effect.gen(function* () {
        const workspaceMemberOperations = yield* WorkspaceMemberOperations;
        const workspaceMemberQueries = yield* WorkspaceMemberQueries;
        const workspaceMemberRepository = yield* WorkspaceMemberRepository;
        const database = yield* Database;

        const patch = yield* Schema.decodeEffect(WorkspaceMemberPatch)({
          username: "  Renamed  ",
        });

        const updated = yield* workspaceMemberOperations.updateSelf(patch);
        expect(updated).toMatchObject({
          id: member.member.id,
          username: "Renamed",
          role: "member",
          userId: user.id,
        });
        expect(
          yield* workspaceMemberQueries.getById(member.member.id)
        ).toMatchObject(updated);
        expect(
          yield* workspaceMemberQueries.getById(peer.member.id)
        ).toMatchObject({
          username: "Peer",
        });
        expect(
          yield* workspaceMemberOperations.updateSelf(
            WorkspaceMemberPatch.make({})
          )
        ).toStrictEqual(updated);

        const queryError = yield* workspaceMemberQueries
          .getById(other.member.id)
          .pipe(Effect.flip);

        const readError = yield* workspaceMemberRepository
          .getById(other.member.id)
          .pipe(Effect.flip);

        const updateError = yield* workspaceMemberRepository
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
          yield* workspaceMemberQueries
            .getById(member.member.id)
            .pipe(Effect.flip)
        ).toBeInstanceOf(WorkspaceMemberNotFoundError);
        expect(
          yield* workspaceMemberOperations.updateSelf(patch).pipe(Effect.flip)
        ).toBeInstanceOf(WorkspaceMemberNotFoundError);
      }).pipe(
        // The repository is checked directly as well as through the operations.
        Effect.provide(WorkspaceMemberRepositoryPgLayer),
        asMember(member)
      );
    }).pipe(Effect.provide(RuntimeTestLayer))
  );
});
