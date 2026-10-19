import type {
  RecordedActivitySummaryQuery,
  RecordedActivitySummary,
} from "@recount/app-ui/host";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import { HttpBody, HttpClient, HttpClientResponse } from "effect/http";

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
import {
  readRecordedActivityEvidence,
  evidenceLimits,
} from "./recorded-activity-evidence.ts";

const screenpipeCaptureStatus = Schema.Struct({ enabled: Schema.Boolean });

const screenpipeHealth = Schema.Struct({
  frame_status: Schema.String,
  vision_db_write_stalled: Schema.Boolean,
});

interface ScreenpipeClientShape {
  readonly setCaptureEnabled: (
    isEnabled: boolean,
    shouldRequestPermissions?: boolean
  ) => Effect.Effect<void, ScreenpipeError>;
  readonly checkHistoryReady: Effect.Effect<void, ScreenpipeError>;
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
            new URL("/health", clientOptions.baseUrl),
            {
              headers: {
                Authorization: `Bearer ${clientOptions.apiKey}`,
              },
            }
          );

          // A degraded recording engine returns a structured health body with HTTP 503.
          if (response.status !== 200 && response.status !== 503) {
            return yield* new ScreenpipeError({
              cause: "Health endpoint rejected the request",
            });
          }

          return yield* Schema.decodeUnknownEffect(screenpipeHealth)(
            yield* response.json
          );
        }).pipe(Effect.mapError((cause) => new ScreenpipeError({ cause })));

        return ScreenpipeClient.of({
          checkHistoryReady: Effect.gen(function* () {
            const response = yield* httpClient.get(
              new URL("/capture", clientOptions.baseUrl),
              { headers: { Authorization: `Bearer ${clientOptions.apiKey}` } }
            );

            yield* HttpClientResponse.filterStatusOk(response);
            yield* Schema.decodeUnknownEffect(screenpipeCaptureStatus)(
              yield* response.json
            );
          }).pipe(
            Effect.mapError(
              () =>
                new ScreenpipeError({ cause: "History service is unavailable" })
            )
          ),
          setCaptureEnabled: (isEnabled, shouldRequestPermissions = false) =>
            Effect.gen(function* () {
              const response = yield* httpClient.post(
                new URL("/capture", clientOptions.baseUrl),
                {
                  headers: { Authorization: `Bearer ${clientOptions.apiKey}` },
                  body: HttpBody.jsonUnsafe({
                    enabled: isEnabled,
                    request_permissions: isEnabled && shouldRequestPermissions,
                  }),
                }
              );

              yield* HttpClientResponse.filterStatusOk(response);

              const result = yield* Schema.decodeUnknownEffect(
                screenpipeCaptureStatus
              )(yield* response.json);

              if (result.enabled !== isEnabled) {
                return yield* new ScreenpipeError({
                  cause: "Capture transition was not acknowledged",
                });
              }

              return yield* Effect.void;
            }).pipe(
              Effect.timeout("15 seconds"),
              Effect.mapError(
                () =>
                  new ScreenpipeError({ cause: "Capture transition failed" })
              )
            ),
          getRecordedActivityEvidence: (query) =>
            readRecordedActivityEvidence(query, (offset) =>
              Effect.gen(function* () {
                const start = yield* Effect.try(() =>
                  DateTime.makeUnsafe(query.start)
                );

                const end = yield* Effect.try(() =>
                  DateTime.makeUnsafe(query.end)
                );

                const urlParams = {
                  content_type: "ocr",
                  start_time: DateTime.formatIso(start),
                  end_time: DateTime.formatIso(end),
                  include_cloud: false,
                  include_frames: false,
                  // Both verification passes must read the database, not a cached first pass.
                  no_cache: true,
                  limit: evidenceLimits.pageSize,
                  offset,
                };

                const response = yield* httpClient
                  .get(new URL("/search", clientOptions.baseUrl), {
                    urlParams,
                    headers: {
                      Authorization: `Bearer ${clientOptions.apiKey}`,
                    },
                  })
                  .pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));

                return yield* response.json;
              }).pipe(
                // Bound each page so a stuck request fails instead of hanging the run.
                Effect.timeout("60 seconds"),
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
              health.frame_status === "ok"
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
              const urlParams = {
                start_time: DateTime.formatIso(query.start),
                end_time: DateTime.formatIso(query.end),
                include_guidance: false,
                include_memories: false,
                include_recording: false,
                include_snippets: false,
              };

              const response = yield* httpClient
                .get(new URL("/activity-summary", clientOptions.baseUrl), {
                  urlParams,
                  headers: {
                    Authorization: `Bearer ${clientOptions.apiKey}`,
                  },
                })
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
