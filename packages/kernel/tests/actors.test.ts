import { describe, expectTypeOf, it } from "@effect/vitest";

import type {
  WorkspaceActorAuthorization,
  WorkspaceActorShape,
} from "../src/actors.ts";

type ActorFacts = Pick<
  WorkspaceActorShape,
  "workspaceId" | "workspaceMemberId" | "role"
>;

type Session = typeof WorkspaceActorAuthorization.cases.Session.Type;

type OauthGrant = typeof WorkspaceActorAuthorization.cases.OauthGrant.Type;

describe("WorkspaceActor", () => {
  it("pairs each Surface only with the authorization that it accepts", () => {
    expectTypeOf<
      ActorFacts & { surface: "app"; authorization: Session }
    >().toExtend<WorkspaceActorShape>();
    expectTypeOf<
      ActorFacts & { surface: "mcp"; authorization: OauthGrant }
    >().toExtend<WorkspaceActorShape>();
    expectTypeOf<
      ActorFacts & { surface: "mcp"; authorization: Session }
    >().not.toExtend<WorkspaceActorShape>();
    expectTypeOf<
      ActorFacts & { surface: "app"; authorization: OauthGrant }
    >().not.toExtend<WorkspaceActorShape>();
  });
});
