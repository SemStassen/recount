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

const Surface = Schema.Literals(["app", "mcp"]);

type Surface = typeof Surface.Type;

export interface WorkspaceActorShape {
  readonly workspaceId: WorkspaceId;
  readonly workspaceMemberId: WorkspaceMemberId;
  readonly role: WorkspaceRole;
  readonly authorization: WorkspaceActorAuthorization;
  readonly surface: Surface;
}

export class WorkspaceActor extends Context.Service<
  WorkspaceActor,
  WorkspaceActorShape
>()("@recount/kernel/WorkspaceActor") {}
