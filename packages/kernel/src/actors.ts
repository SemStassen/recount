import { Context, Schema } from "effect";

import type {
  SessionId,
  UserId,
  WorkspaceId,
  WorkspaceMemberId,
} from "./ids.ts";
import { OauthScope } from "./oauth-scope.ts";
import type { EmailAddress, WorkspaceRole } from "./primitives.ts";

interface UserActorShape {
  readonly sessionId: SessionId;
  readonly userId: UserId;
  readonly fullName: string;
  readonly email: EmailAddress;
  readonly emailVerified: boolean;
}

export class UserActor extends Context.Service<UserActor, UserActorShape>()(
  "@recount/kernel/UserActor"
) {}

export const WorkspaceActorAuthorization = Schema.TaggedUnion({
  Session: {},
  OauthGrant: {
    scopes: Schema.Array(OauthScope),
    clientId: Schema.NonEmptyString,
  },
});

export type WorkspaceActorAuthorization =
  typeof WorkspaceActorAuthorization.Type;

const SurfaceAuthorization = Schema.Union([
  Schema.Struct({
    surface: Schema.Literal("app"),
    authorization: WorkspaceActorAuthorization.cases.Session,
  }),
  Schema.Struct({
    surface: Schema.Literal("mcp"),
    authorization: WorkspaceActorAuthorization.cases.OauthGrant,
  }),
]).pipe(Schema.toTaggedUnion("surface"));

export type WorkspaceActorShape = {
  readonly workspaceId: WorkspaceId;
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly role: WorkspaceRole;
} & typeof SurfaceAuthorization.Type;

export class WorkspaceActor extends Context.Service<
  WorkspaceActor,
  WorkspaceActorShape
>()("@recount/kernel/WorkspaceActor") {}
