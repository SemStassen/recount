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

export const EmailAddress = Schema.Trim.check(
  Schema.isPattern(/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/u),
  Schema.isLowercased()
).pipe(Schema.brand("EmailAddress"));

export type EmailAddress = typeof EmailAddress.Type;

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

/** The weekday a week starts on, numbered as Effect's DateTime does: 0 is Sunday, 1 is Monday. */
export const WeekStartsOn = Schema.Literals([0, 1, 2, 3, 4, 5, 6]);

export type WeekStartsOn = typeof WeekStartsOn.Type;
