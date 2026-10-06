import { WorkEvidence } from "@recount/interface/platform";
import { Array as EffectArray, Effect, Order, Schema } from "effect";

import { RecordedActivityEvidenceError } from "../../shared/recorded-activity-contracts.ts";
import type { RecordedActivityEvidenceQuery } from "../../shared/recorded-activity-contracts.ts";
import type { ScreenpipeError } from "./errors.ts";

const searchPage = Schema.Struct({
  data: Schema.Array(
    Schema.Struct({
      type: Schema.Literal("OCR"),
      content: Schema.Struct({
        frame_id: Schema.Number.check(
          Schema.isInt(),
          Schema.isGreaterThanOrEqualTo(0)
        ),
        timestamp: Schema.String,
        app_name: Schema.String,
        window_name: Schema.String,
        browser_url: Schema.NullOr(Schema.String),
        text: Schema.String,
        focused: Schema.NullOr(Schema.Boolean),
        device_name: Schema.String,
      }),
    })
  ),
  pagination: Schema.Struct({
    offset: Schema.Number,
    limit: Schema.Number,
    total: Schema.Number.check(
      Schema.isInt(),
      Schema.isGreaterThanOrEqualTo(0)
    ),
  }),
});

export const evidenceLimits = {
  pageSize: 500,
  records: 100_000,
  bytes: 50_000_000,
};

/** Offset pagination has no snapshot token. Two identical complete reads or no result. */
export const readRecordedActivityEvidence = (
  query: RecordedActivityEvidenceQuery,
  fetchPage: (offset: number) => Effect.Effect<unknown, ScreenpipeError>
) =>
  Effect.gen(function* () {
    if (
      !Number.isFinite(query.start) ||
      !Number.isFinite(query.end) ||
      query.end <= query.start
    ) {
      return yield* new RecordedActivityEvidenceError({
        reason: "invalidResult",
      });
    }

    const read = Effect.gen(function* () {
      const observations = new Map<string, WorkEvidence>();
      let expected: number | undefined;
      let offset = 0;
      let bytes = 0;

      while (true) {
        const page = yield* Schema.decodeUnknownEffect(searchPage)(
          yield* fetchPage(offset)
        ).pipe(
          Effect.mapError(
            () => new RecordedActivityEvidenceError({ reason: "invalidResult" })
          )
        );

        if (
          page.pagination.offset !== offset ||
          page.pagination.limit !== evidenceLimits.pageSize ||
          (expected !== undefined && expected !== page.pagination.total)
        ) {
          return yield* new RecordedActivityEvidenceError({
            reason: "evidenceChanged",
          });
        }

        expected = page.pagination.total;

        if (expected > evidenceLimits.records) {
          return yield* new RecordedActivityEvidenceError({
            reason: "limitExceeded",
          });
        }

        if (
          page.data.length > evidenceLimits.pageSize ||
          offset + page.data.length > expected ||
          (page.data.length === 0 && offset < expected)
        ) {
          return yield* new RecordedActivityEvidenceError({
            reason: "evidenceChanged",
          });
        }

        for (const { content } of page.data) {
          const timestamp = Date.parse(content.timestamp);

          if (!Number.isFinite(timestamp)) {
            return yield* new RecordedActivityEvidenceError({
              reason: "invalidResult",
            });
          }

          const observation = WorkEvidence.make({
            id: String(content.frame_id),
            timestamp,
            app: content.app_name,
            window: content.window_name,
            url: content.browser_url,
            text: content.text,
            focused: content.focused,
            display: content.device_name,
          });

          if (!Number.isFinite(observation.timestamp)) {
            return yield* new RecordedActivityEvidenceError({
              reason: "invalidResult",
            });
          }

          bytes += new TextEncoder().encode(JSON.stringify(observation)).length;

          if (bytes > evidenceLimits.bytes) {
            return yield* new RecordedActivityEvidenceError({
              reason: "limitExceeded",
            });
          }

          const existing = observations.get(observation.id);

          if (
            existing &&
            JSON.stringify(existing) !== JSON.stringify(observation)
          ) {
            return yield* new RecordedActivityEvidenceError({
              reason: "evidenceChanged",
            });
          }

          observations.set(observation.id, observation);
        }

        offset += page.data.length;

        if (offset >= expected) {
          break;
        }
      }

      // A repeated frame on different offset pages could mask a skipped row.
      if (observations.size !== expected) {
        return yield* new RecordedActivityEvidenceError({
          reason: "evidenceChanged",
        });
      }

      return EffectArray.sort(
        [...observations.values()],
        Order.make(
          (a: WorkEvidence, b: WorkEvidence) =>
            Order.Number(a.timestamp, b.timestamp) || Order.String(a.id, b.id)
        )
      );
    });

    const first = yield* read;
    const second = yield* read;

    if (JSON.stringify(first) !== JSON.stringify(second)) {
      return yield* new RecordedActivityEvidenceError({
        reason: "evidenceChanged",
      });
    }

    return {
      ...query,
      observations: first.filter(
        (e) => e.timestamp >= query.start && e.timestamp < query.end
      ),
    };
  });
