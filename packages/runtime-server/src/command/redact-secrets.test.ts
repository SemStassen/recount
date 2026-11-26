import { describe, expect, it } from "@effect/vitest";
import { Option } from "effect";

import { redactSecrets } from "./redact-secrets.ts";

const credentials = {
  provider: "linear",
  secrets: { apiKey: "linear-token" },
};

describe(redactSecrets, () => {
  it("replaces each value that is a secret", () => {
    expect(redactSecrets(["linear-token"], credentials)).toStrictEqual(
      Option.some({ provider: "linear", secrets: { apiKey: "<redacted>" } })
    );
  });

  it("ignores a secret that only a key name holds", () => {
    expect(
      redactSecrets(["Key"], { secrets: { apiKey: "Key" } })
    ).toStrictEqual(Option.some({ secrets: { apiKey: "<redacted>" } }));
  });

  it("answers None when a longer value still holds a secret", () => {
    expect(
      redactSecrets(["line"], {
        provider: "linear",
        secrets: { apiKey: "line" },
      })
    ).toStrictEqual(Option.none());
  });

  it("hides nothing for an empty secret", () => {
    const withEmptyValue = { ...credentials, description: "" };

    expect(redactSecrets([""], withEmptyValue)).toStrictEqual(
      Option.some(withEmptyValue)
    );
  });
});
