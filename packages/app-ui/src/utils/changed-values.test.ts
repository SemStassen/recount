import { DateTime, Schema } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { changedValues } from "#utils/changed-values.ts";

describe(changedValues, () => {
  const original = { name: "Website", isBillable: true };

  it("omits untouched fields while preserving a change to false", () => {
    expect(
      changedValues(original, { name: "Website", isBillable: false })
    ).toStrictEqual({ isBillable: false });
  });

  it("omits a field whose edit was reverted", () => {
    const edited = { name: "Redesign", isBillable: true };

    expect(changedValues(original, edited)).toStrictEqual({ name: "Redesign" });
    edited.name = original.name;

    expect(changedValues(original, edited)).toStrictEqual({});
  });

  it("compares a later edit against the saved values", () => {
    const saved = { name: "Redesign", isBillable: true };

    expect(changedValues(original, saved)).toStrictEqual({ name: "Redesign" });
    expect(
      changedValues(saved, { name: "Redesign", isBillable: false })
    ).toStrictEqual({
      isBillable: false,
    });
    expect(changedValues(saved, saved)).toStrictEqual({});
  });

  it("omits Effect values that are equal but not the same object", () => {
    const baseline = {
      at: Schema.decodeSync(Schema.DateTimeUtcFromMillis)(0),
      projectId: "project-1",
    };

    const values = {
      at: Schema.decodeSync(Schema.DateTimeUtcFromMillis)(0),
      projectId: "project-1",
    };

    expect(baseline.at).not.toBe(values.at);
    expect(DateTime.toEpochMillis(baseline.at)).toBe(
      DateTime.toEpochMillis(values.at)
    );
    expect(changedValues(baseline, values)).toStrictEqual({});
  });
});
