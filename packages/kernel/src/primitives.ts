import { Schema } from "effect";

const regex = {
  email: /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/u,
  slug: /^[a-z0-9]+(?:-[a-z0-9]+)*$/u,
  hexColor:
    /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/u,
};

export const Email = Schema.NonEmptyString.check(
  Schema.isPattern(regex.email)
).pipe(Schema.brand("Email"));

export type Email = typeof Email.Type;

export const Slug = Schema.NonEmptyString.check(
  Schema.isPattern(regex.slug)
).pipe(Schema.brand("Slug"));

export type Slug = typeof Slug.Type;

export const HexColor = Schema.NonEmptyString.check(
  Schema.isPattern(regex.hexColor)
).pipe(Schema.brand("HexColor"));

export type HexColor = typeof HexColor.Type;

export const WorkspaceRole = Schema.Literals(["owner", "admin", "member"]);

export type WorkspaceRole = typeof WorkspaceRole.Type;
