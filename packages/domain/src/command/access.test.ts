import { describe, expect, it } from "@effect/vitest";
import {
  ActorVia,
  generateUuid,
  SessionId,
  WorkspaceId,
  WorkspaceMemberId,
  WorkspaceRole,
} from "@recount/kernel";
import { Effect } from "effect";

import { workspaceCommandsByTag } from "./workspace-command.ts";

const actorWithRole = (role: WorkspaceRole) => ({
  workspaceId: WorkspaceId.make(generateUuid()),
  workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
  role,
  via: ActorVia.cases.Session.make({
    sessionId: SessionId.make(generateUuid()),
    desktopVersion: null,
  }),
});

describe("Command access", () => {
  it.effect(
    "records which Workspace Roles may run each Workspace Command; User Commands have no role and are not listed",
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
