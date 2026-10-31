import { describe, expect, it } from "@effect/vitest";
import { Option } from "effect";

import {
  minimumProtocolRevision,
  protocolRevision,
  releasedProtocolRevision,
} from "#rpc/v1/index.ts";

import { incompatibilities } from "./compatibility.ts";
import { decodeSurface, makeSurface } from "./surface.ts";
import snapshot from "./v1-surface.json" with { type: "json" };

describe("v1 surface", () => {
  it("serves at least the current revision", () => {
    expect(
      minimumProtocolRevision.localeCompare(protocolRevision)
    ).toBeLessThanOrEqual(0);
    expect(
      Option.exists(
        releasedProtocolRevision,
        (released) => released > protocolRevision
      )
    ).toBe(false);
  });

  it("stays compatible with the snapshot of its revision", () => {
    const released = decodeSurface(snapshot);

    expect(
      released.protocolRevision,
      "The protocol revision changed. Run `bun run snapshot:surface` in packages/protocol to record the new surface."
    ).toBe(protocolRevision);

    expect(
      incompatibilities(released, makeSurface()),
      "A client of this revision would break. Make the change additive, or raise protocolRevision when the revision is released, then run `bun run snapshot:surface`."
    ).toStrictEqual([]);
  });
});
