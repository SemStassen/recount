import { describe, expect, it } from "@effect/vitest";
import { Schema } from "effect";

import { incompatibilities } from "./compatibility.ts";
import { makeSurface, Surface } from "./surface.ts";
import snapshot from "./v1-surface.json" with { type: "json" };

describe("v1 surface", () => {
  it("stays compatible with the oldest served desktop build", () => {
    expect(
      incompatibilities(
        Schema.decodeUnknownSync(Surface, { onExcessProperty: "error" })(
          snapshot
        ),
        makeSurface()
      ),
      "A served desktop build would break. Make the change additive. Otherwise, release a build with the new shape, raise minimumDesktopVersion in apps/api past the older builds, then run `bun run snapshot:surface`."
    ).toStrictEqual([]);
  });
});
