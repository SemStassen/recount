import { describe, expect, it } from "@effect/vitest";
import { Schema } from "effect";

import { CommandId } from "./ids.ts";
import { deriveUuid, generateUuid } from "./utils.ts";

describe(deriveUuid, () => {
  it("derives a deterministic UUIDv7 that keeps the parent timestamp prefix", () => {
    const parent = generateUuid();
    const first = deriveUuid(parent, "project:create:ext-1");
    const second = deriveUuid(parent, "project:create:ext-1");

    expect(first).toBe(second);
    expect(Schema.is(CommandId)(first)).toBe(true);
    expect(first.slice(0, 13)).toBe(parent.slice(0, 13));
  });

  it("separates distinct step keys and distinct parent namespaces", () => {
    const firstParent = generateUuid();
    const secondParent = generateUuid();

    expect(deriveUuid(firstParent, "step:a")).not.toBe(
      deriveUuid(firstParent, "step:b")
    );
    expect(deriveUuid(firstParent, "step:a")).not.toBe(
      deriveUuid(secondParent, "step:a")
    );
  });
});
