import { describe, expect, it } from "@effect/vitest";
import {
  generateUuid,
  makeWorkspaceActor,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Effect } from "effect";

import { workspaceCommandsByTag } from "#command/workspace-command.ts";

const actorWithRole = (role: WorkspaceRole) =>
  makeWorkspaceActor({
    workspaceId: WorkspaceId.make(generateUuid()),
    workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
    role,
  });

describe("Command access", () => {
  it.effect(
    "records which Workspace Roles may run each Workspace Command",
    () =>
      Effect.gen(function* () {
        const lines = yield* Effect.forEach(
          Object.values(workspaceCommandsByTag),
          ({ tag, access }) =>
            Effect.filter(
              WorkspaceRole.literals,
              (role) => Effect.isSuccess(access.authorize(actorWithRole(role))),
              { concurrency: "unbounded" }
            ).pipe(Effect.map((admitted) => `${tag}: ${admitted.join(", ")}`)),
          { concurrency: "unbounded" }
        );

        yield* Effect.promise(async () => {
          await expect(`${lines.toSorted().join("\n")}\n`).toMatchFileSnapshot(
            "./access.snapshot.txt"
          );
        });
      })
  );
});
