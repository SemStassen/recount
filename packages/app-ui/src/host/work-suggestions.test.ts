import { WorkspaceId } from "@recount/kernel";
import { DateTime } from "effect";
import { describe, expect, it } from "vite-plus/test";

import { workSuggestionDayRange } from "./work-suggestions.ts";

const workspaceId = WorkspaceId.make("01890a5d-ac96-774b-bcce-b302099a8057");

describe("work suggestion day range", () => {
  it("covers the whole calendar day in the given zone, including a 25-hour one", () => {
    const fallBack = DateTime.makeZonedUnsafe("2026-10-25T15:00:00", {
      timeZone: "Europe/Amsterdam",
      adjustForTimeZone: true,
    });

    expect(workSuggestionDayRange(workspaceId, fallBack)).toStrictEqual({
      workspaceId,
      period: {
        start: DateTime.makeUnsafe("2026-10-24T22:00:00Z"),
        end: DateTime.makeUnsafe("2026-10-25T23:00:00Z"),
      },
    });
  });
});
