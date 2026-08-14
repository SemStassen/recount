import { Schema } from "effect";

import { WorkspaceId } from "./ids.ts";

const regex = {
  email: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/u,
  slug: /^[a-z0-9]+(?:-[a-z0-9]+)*$/u,
};

export type Email = typeof Email.Type;
export const Email = Schema.NonEmptyString.check(
  Schema.isPattern(regex.email)
).pipe(Schema.brand("Email"));

export type Slug = typeof Slug.Type;
export const Slug = Schema.NonEmptyString.check(
  Schema.isPattern(regex.slug)
).pipe(Schema.brand("Slug"));

export type NonEmptyTrimmedString = typeof NonEmptyTrimmedString.Type;
export const NonEmptyTrimmedString = Schema.Trim.check(
  Schema.isMinLength(1)
).annotate({ identifier: "NonEmptyTrimmedString" });

export type WorkspaceRole = typeof WorkspaceRole.Type;
export const WorkspaceRole = Schema.Literals(["owner", "admin", "member"]);

export type WorkspaceScope = typeof WorkspaceScope.Type;
export const WorkspaceScope = Schema.Struct({
  workspaceId: WorkspaceId,
});
