import type {
  RecordedActivitySummaryQuery,
  RecordedActivitySummary,
} from "@recount/app-ui/host";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/http";

import type {
  RecordedActivityEvidence,
  RecordedActivityEvidenceQuery,
  RecordedActivityEvidenceError,
} from "../../shared/recorded-activity-contracts.ts";
import {
  ScreenpipeActivitySummary,
  toRecordedActivitySummary,
} from "./activity-summary.ts";
import { ScreenpipeError } from "./errors.ts";
import type { paths } from "./generated/api.gen.ts";
import {
  readRecordedActivityEvidence,
  evidenceLimits,
} from "./recorded-activity-evidence.ts";
import type { ScreenpipeActivitySummaryQuery } from "./schema.ts";

const screenpipeHealth = Schema.Struct({
  frame_status: Schema.String,
  vision_db_write_stalled: Schema.Boolean,
});

interface ScreenpipeClientShape {
  readonly checkCaptureReady: Effect.Effect<void, ScreenpipeError>;
  readonly getRecordedActivityEvidence: (
    query: RecordedActivityEvidenceQuery
  ) => Effect.Effect<
    RecordedActivityEvidence,
    ScreenpipeError | RecordedActivityEvidenceError
  >;
  readonly getHealth: Effect.Effect<
    typeof screenpipeHealth.Type,
    ScreenpipeError
  >;
  readonly getRecordedActivitySummary: (
    query: RecordedActivitySummaryQuery
  ) => Effect.Effect<RecordedActivitySummary, ScreenpipeError>;
}

export class ScreenpipeClient extends Context.Service<
  ScreenpipeClient,
  ScreenpipeClientShape
>()("@recount/desktop/ScreenpipeClient") {
  static readonly layer = (clientOptions: {
    readonly baseUrl: URL;
    readonly apiKey: string;
  }) =>
    Layer.effect(
      ScreenpipeClient,
      Effect.gen(function* () {
        const httpClient = yield* HttpClient.HttpClient;

        const getHealth = Effect.gen(function* () {
          const response = yield* httpClient.get(
            new URL("/health" satisfies keyof paths, clientOptions.baseUrl),
            {
              headers: {
                Authorization: `Bearer ${clientOptions.apiKey}`,
              },
            }
          );

          yield* HttpClientResponse.filterStatusOk(response);

          return yield* Schema.decodeUnknownEffect(screenpipeHealth)(
            yield* response.json
          );
        }).pipe(Effect.mapError((cause) => new ScreenpipeError({ cause })));

        return ScreenpipeClient.of({
          getRecordedActivityEvidence: (query) =>
            readRecordedActivityEvidence(query, (offset) =>
              Effect.gen(function* () {
                const start = yield* Effect.try(() =>
                  DateTime.makeUnsafe(query.start)
                );

                const end = yield* Effect.try(() =>
                  DateTime.makeUnsafe(query.end)
                );

                const urlParams: NonNullable<
                  paths["/search"]["get"]["parameters"]["query"]
                > = {
                  content_type: "ocr",
                  start_time: DateTime.formatIso(start),
                  end_time: DateTime.formatIso(end),
                  include_cloud: false,
                  include_frames: false,
                  limit: evidenceLimits.pageSize,
                  offset,
                };

                const response = yield* httpClient
                  .get(
                    new URL(
                      "/search" satisfies keyof paths,
                      clientOptions.baseUrl
                    ),
                    {
                      urlParams,
                      headers: {
                        Authorization: `Bearer ${clientOptions.apiKey}`,
                      },
                    }
                  )
                  .pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));

                return yield* response.json;
              }).pipe(
                Effect.mapError(
                  () =>
                    new ScreenpipeError({
                      cause: "Local evidence request failed",
                    })
                )
              )
            ),
          getHealth,
          checkCaptureReady: getHealth.pipe(
            Effect.flatMap((health) =>
              health.frame_status === "ok" && !health.vision_db_write_stalled
                ? Effect.void
                : Effect.fail(
                    new ScreenpipeError({
                      cause: `Visual capture is not ready (${health.frame_status})`,
                    })
                  )
            )
          ),

          getRecordedActivitySummary: (query) =>
            Effect.gen(function* () {
              const urlParams: ScreenpipeActivitySummaryQuery = {
                start_time: DateTime.formatIso(query.start),
                end_time: DateTime.formatIso(query.end),
                include_guidance: false,
                include_memories: false,
                include_recording: false,
                include_snippets: false,
              };

              const response = yield* httpClient
                .get(
                  new URL(
                    "/activity-summary" satisfies keyof paths,
                    clientOptions.baseUrl
                  ),
                  {
                    urlParams,
                    headers: {
                      Authorization: `Bearer ${clientOptions.apiKey}`,
                    },
                  }
                )
                .pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));

              const result = yield* response.json;

              const summary = yield* Schema.decodeUnknownEffect(
                ScreenpipeActivitySummary
              )(result);

              return toRecordedActivitySummary(summary);
            }).pipe(Effect.mapError((e) => new ScreenpipeError({ cause: e }))),
        });
      })
    );
}
