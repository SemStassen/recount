import { Schema, SchemaTransformation } from "effect";

export const HttpUrlString = Schema.String.check(
  Schema.makeFilter(
    (value) => {
      const url = URL.parse(value);

      return url?.protocol === "http:" || url?.protocol === "https:";
    },
    { message: "Expected an absolute HTTP(S) URL" }
  )
);

export const HttpUrlFromString = HttpUrlString.pipe(
  Schema.decodeTo(Schema.URL, SchemaTransformation.urlFromString)
);

export const Email = Schema.NonEmptyString.check(
  Schema.isPattern(/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/u)
).pipe(Schema.brand("Email"));

export type Email = typeof Email.Type;

export const Slug = Schema.NonEmptyString.check(
  Schema.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/u)
).pipe(Schema.brand("Slug"));

export type Slug = typeof Slug.Type;

export const HexColor = Schema.NonEmptyString.check(
  Schema.isPattern(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/u)
).pipe(Schema.brand("HexColor"));

export type HexColor = typeof HexColor.Type;

export const WorkspaceRole = Schema.Literals(["owner", "admin", "member"]);

export type WorkspaceRole = typeof WorkspaceRole.Type;
