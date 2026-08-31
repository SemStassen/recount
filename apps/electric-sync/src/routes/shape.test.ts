import { assert, describe, it } from "@effect/vitest";

import { ELECTRIC_RESPONSE_HEADERS, shapeResponseHeaders } from "./shape.ts";

describe("Electric shape proxy", () => {
  it("keeps the ShapeStream continuation headers exposed to browser clients", () => {
    assert.deepStrictEqual(ELECTRIC_RESPONSE_HEADERS, [
      "electric-handle",
      "electric-offset",
      "electric-schema",
      "electric-cursor",
      "electric-up-to-date",
    ]);
  });

  it("isolates workspace responses and removes stale body headers", () => {
    assert.deepStrictEqual(
      shapeResponseHeaders({
        "content-encoding": "gzip",
        "content-length": "42",
        "electric-handle": "shape-1",
      }),
      {
        "cache-control": "no-store",
        "electric-handle": "shape-1",
        vary: "Cookie, workspace",
      }
    );
  });
});
