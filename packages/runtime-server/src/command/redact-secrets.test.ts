import { describe, expect, it } from "@effect/vitest";
import { Exit, Option, Redacted, Schema } from "effect";

import { toRedactedJsonCodec } from "./redact-secrets.ts";

const NonEmptySecret = Schema.RedactedFromValue(
  Schema.Trim.check(Schema.isMinLength(1))
);

const Credentials = Schema.Struct({
  provider: Schema.Literal("linear"),
  secrets: Schema.Struct({
    apiKey: NonEmptySecret,
  }),
});

describe(toRedactedJsonCodec, () => {
  it("encodes RedactedFromValue fields as <redacted>", () => {
    const codec = toRedactedJsonCodec(Credentials);

    expect(
      Schema.encodeSync(codec)({
        provider: "linear",
        secrets: { apiKey: Redacted.make("linear-token") },
      })
    ).toStrictEqual({
      provider: "linear",
      secrets: { apiKey: "<redacted>" },
    });
  });

  it("does not collide when a secret is a substring of another field", () => {
    const codec = toRedactedJsonCodec(Credentials);

    expect(
      Schema.encodeSync(codec)({
        provider: "linear",
        secrets: { apiKey: Redacted.make("line") },
      })
    ).toStrictEqual({
      provider: "linear",
      secrets: { apiKey: "<redacted>" },
    });
  });

  it("redacts empty secrets, non-string secrets and nested containers", () => {
    const Nested = Schema.Struct({
      empty: Schema.Redacted(Schema.String),
      structured: Schema.Redacted(Schema.Struct({ token: Schema.String })),
      optional: Schema.optionalKey(Schema.Redacted(Schema.String)),
      maybe: Schema.OptionFromNullOr(NonEmptySecret),
      list: Schema.Array(NonEmptySecret),
    });

    const codec = toRedactedJsonCodec(Nested);

    expect(
      Schema.encodeSync(codec)({
        empty: Redacted.make(""),
        structured: Redacted.make({ token: "secret" }),
        maybe: Option.some(Redacted.make("opt-secret")),
        list: [Redacted.make("a"), Redacted.make("b")],
      })
    ).toStrictEqual({
      empty: "<redacted>",
      structured: "<redacted>",
      maybe: "<redacted>",
      list: ["<redacted>", "<redacted>"],
    });
  });

  it("refuses to decode a redacted secret", () => {
    const codec = toRedactedJsonCodec(Credentials);

    expect(
      Exit.isFailure(
        Schema.decodeExit(codec)({
          provider: "linear",
          secrets: { apiKey: "<redacted>" },
        })
      )
    ).toBe(true);
  });

  it("fails closed when a Redacted value sits inside Schema.Unknown", () => {
    const codec = toRedactedJsonCodec(Schema.Struct({ raw: Schema.Unknown }));

    expect(
      Exit.isFailure(
        Schema.encodeUnknownExit(codec)({ raw: Redacted.make("leaked") })
      )
    ).toBe(true);
  });
});
