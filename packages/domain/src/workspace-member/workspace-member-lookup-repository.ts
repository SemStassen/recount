import type { EmailAddress, WorkspaceMemberId } from "@recount/kernel";
import { Context } from "effect";
import type { Effect, Option } from "effect";

import type { User } from "#identity";

import type { WorkspaceMemberNotFoundError } from "./workspace-member-errors.ts";
import type { WorkspaceMember } from "./workspace-member.ts";

interface WorkspaceMemberLookupRepositoryShape {
  readonly getById: (
    id: WorkspaceMemberId
  ) => Effect.Effect<WorkspaceMember, WorkspaceMemberNotFoundError>;
  /** Workspace Members whose User's email matches, and Inactive Workspace Members without a User whose link email matches. Oldest first. */
  readonly listByEmail: (
    email: EmailAddress
  ) => Effect.Effect<ReadonlyArray<WorkspaceMember>>;
  /** None for a Workspace Member without a User. */
  readonly findUser: (
    id: WorkspaceMemberId
  ) => Effect.Effect<Option.Option<Pick<User, "id" | "fullName" | "email">>>;
}

export class WorkspaceMemberLookupRepository extends Context.Service<
  WorkspaceMemberLookupRepository,
  WorkspaceMemberLookupRepositoryShape
>()("@recount/domain/workspace-member/WorkspaceMemberLookupRepository") {}
