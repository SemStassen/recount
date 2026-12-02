import { describe, expect, it } from "@effect/vitest";
import { DateTime, Effect } from "effect";

import {
  evidenceLimits,
  readRecordedActivityEvidence,
} from "./recorded-activity-evidence.ts";

const start = Date.parse("2026-10-02T08:00:00Z");

const query = {
  start: DateTime.makeUnsafe(start),
  end: DateTime.makeUnsafe(start + 3 * 86_400_000),
};

/** One page of a search over `total` OCR rows, one row per second. */
const searchPage = (
  offset: number,
  total: number,
  timestamp = (frame: number) => new Date(start + frame * 1000).toISOString()
) => ({
  data: Array.from(
    { length: Math.max(0, Math.min(evidenceLimits.pageSize, total - offset)) },
    (_, index) => ({
      type: "OCR",
      content: {
        frame_id: offset + index,
        timestamp: timestamp(offset + index),
        app_name: "Editor",
        window_name: "Recount",
        browser_url: null,
        text: "Source",
        focused: true,
        device_name: "display-1",
      },
    })
  ),
  pagination: { offset, limit: evidenceLimits.pageSize, total },
});

describe("recorded activity evidence", () => {
  it.effect("a read spanning several pages keeps every page", () =>
    Effect.gen(function* () {
      const total = evidenceLimits.pageSize + 1;

      const evidence = yield* readRecordedActivityEvidence(query, (offset) =>
        Effect.succeed(searchPage(offset, total))
      );

      expect(evidence.observations).toHaveLength(total);
    })
  );

  it.effect.each([
    [
      "rows arrive between pages",
      "evidenceChanged",
      (offset: number) =>
        searchPage(offset, offset + evidenceLimits.pageSize + 1),
    ],
    [
      "a timestamp is malformed",
      "invalidResult",
      (offset: number) => searchPage(offset, 1, () => "bad"),
    ],
  ] as const)(
    "a read fails rather than returning partial evidence when %s",
    ([, reason, page]) =>
      Effect.gen(function* () {
        const error = yield* readRecordedActivityEvidence(query, (offset) =>
          Effect.succeed(page(offset))
        ).pipe(Effect.flip);

        expect(error).toMatchObject({ reason });
      })
  );
});
