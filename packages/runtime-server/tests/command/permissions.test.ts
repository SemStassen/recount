import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import { SyncCommand } from "@recount/domain/command";
import { AuthorizationError } from "@recount/kernel";
import { Arbitrary, Effect } from "effect";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { dispatchAs, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

// Members have none of the permissions, and access is checked before the Command's fields are read.
const permissionedCommands = SyncCommand.members.flatMap((schema) => {
  const [permission] = schema.access.permissions;

  if (permission === undefined) {
    return [];
  }

  return [{ tag: schema.tag, schema, permission }];
});

describe("Sync Command permissions", () => {
  it.effect.each(permissionedCommands)(
    "refuses $tag from a Member without logging it",
    ({ schema, permission }) =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const [command] = yield* Arbitrary.sampleEffect(
          Arbitrary.schema(schema),
          { count: 1, seed: 1 }
        );

        if (command === undefined) {
          expect.fail("No Command was generated");
        }

        const error = yield* dispatchAs(member)(command).pipe(Effect.flip);

        const logged = yield* database.drizzle
          .select()
          .from(commandLogTable)
          .execute();

        expect(error).toStrictEqual(new AuthorizationError({ permission }));
        expect(logged).toStrictEqual([]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
