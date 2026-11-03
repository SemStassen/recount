import type {
  RecordedActivitySummaryQuery,
  RecordedActivitySummary,
} from "@recount/app-ui/host";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import {
  HttpBody,
  HttpClient,
  HttpClientRequest,
  HttpClientResponse,
} from "effect/http";

import type {
  RecordedActivityEvidence,
  RecordedActivityEvidenceQuery,
  RecordedActivityEvidenceError,
} from "../recording-engine.ts";
import {
  ScreenpipeActivitySummary,
  toRecordedActivitySummary,
} from "./activity-summary.ts";
import { ScreenpipeError } from "./errors.ts";
import {
  readRecordedActivityEvidence,
  evidenceLimits,
} from "./recorded-activity-evidence.ts";

const ScreenpipeCaptureStatus = Schema.Struct({ enabled: Schema.Boolean });

const ScreenpipeHealth = Schema.Struct({
  frame_status: Schema.String,
  vision_db_write_stalled: Schema.Boolean,
});

export type ScreenpipeHealth = typeof ScreenpipeHealth.Type;

interface ScreenpipeClientShape {
  readonly setCaptureEnabled: (
    isEnabled: boolean,
    shouldRequestPermissions?: boolean
  ) => Effect.Effect<void, ScreenpipeError>;
  /** The capture status route is served by the history server, so it doubles as its readiness probe. */
  readonly checkHistoryReady: Effect.Effect<void, ScreenpipeError>;
  readonly checkCaptureReady: Effect.Effect<void, ScreenpipeError>;
  readonly getHealth: Effect.Effect<ScreenpipeHealth, ScreenpipeError>;
  readonly getRecordedActivityEvidence: (
    query: RecordedActivityEvidenceQuery
  ) => Effect.Effect<
    RecordedActivityEvidence,
    ScreenpipeError | RecordedActivityEvidenceError
  >;
  readonly getRecordedActivitySummary: (
    query: RecordedActivitySummaryQuery
  ) => Effect.Effect<RecordedActivitySummary, ScreenpipeError>;
}

interface ScreenpipeClientOptions {
  readonly baseUrl: URL;
  readonly apiKey: string;
}

/** Authenticated HTTP access to one running recording engine. Responses enter as `unknown` and are decoded here. */
export class ScreenpipeClient extends Context.Service<
  ScreenpipeClient,
  ScreenpipeClientShape
>()("@recount/desktop/ScreenpipeClient") {
  static readonly layer = (options: ScreenpipeClientOptions) =>
    Layer.effect(
      ScreenpipeClient,
      Effect.gen(function* () {
        const httpClient = (yield* HttpClient.HttpClient).pipe(
          HttpClient.mapRequest((request) =>
            request.pipe(
              HttpClientRequest.prependUrl(options.baseUrl.href),
              HttpClientRequest.bearerToken(options.apiKey)
            )
          )
        );

        const getHealth = Effect.gen(function* () {
          const response = yield* httpClient.get("/health");

          // A degraded recording engine returns a structured health body with HTTP 503.
          if (response.status !== 200 && response.status !== 503) {
            return yield* new ScreenpipeError({
              cause: `Health endpoint responded with HTTP ${response.status}`,
            });
          }

          return yield* response.json.pipe(
            Effect.flatMap(Schema.decodeUnknownEffect(ScreenpipeHealth))
          );
        }).pipe(
          Effect.catchTag(["HttpClientError", "SchemaError"], (cause) =>
            Effect.fail(new ScreenpipeError({ cause }))
          )
        );

        return ScreenpipeClient.of({
          setCaptureEnabled: Effect.fn("ScreenpipeClient.setCaptureEnabled")(
            function* (isEnabled, shouldRequestPermissions = false) {
              const response = yield* httpClient
                .post("/capture", {
                  body: HttpBody.jsonUnsafe({
                    enabled: isEnabled,
                    request_permissions: isEnabled && shouldRequestPermissions,
                  }),
                })
                .pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));

              const status = yield* response.json.pipe(
                Effect.flatMap(
                  Schema.decodeUnknownEffect(ScreenpipeCaptureStatus)
                )
              );

              if (status.enabled !== isEnabled) {
                return yield* new ScreenpipeError({
                  cause: "Capture transition was not acknowledged",
                });
              }

              return yield* Effect.void;
            },
            Effect.timeoutOrElse({
              duration: "15 seconds",
              orElse: () =>
                Effect.fail(
                  new ScreenpipeError({
                    cause: "Capture transition timed out",
                  })
                ),
            }),
            Effect.catchTag(["HttpClientError", "SchemaError"], (cause) =>
              Effect.fail(new ScreenpipeError({ cause }))
            )
          ),
          checkHistoryReady: Effect.gen(function* () {
            const response = yield* httpClient
              .get("/capture")
              .pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));

            yield* response.json.pipe(
              Effect.flatMap(
                Schema.decodeUnknownEffect(ScreenpipeCaptureStatus)
              )
            );
          }).pipe(Effect.mapError((cause) => new ScreenpipeError({ cause }))),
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
          getHealth,
          getRecordedActivityEvidence: (query) =>
            readRecordedActivityEvidence(
              query,
              Effect.fnUntraced(
                function* (offset) {
                  // An instant out of range fails as a ScreenpipeError, not as a defect.
                  const [startTime, endTime] = yield* Effect.try(() => [
                    DateTime.formatIso(DateTime.makeUnsafe(query.start)),
                    DateTime.formatIso(DateTime.makeUnsafe(query.end)),
                  ]);

                  const response = yield* httpClient
                    .get("/search", {
                      urlParams: {
                        content_type: "ocr",
                        start_time: startTime,
                        end_time: endTime,
                        include_cloud: false,
                        include_frames: false,
                        // Read the database, not a response that an earlier run cached.
                        no_cache: true,
                        limit: evidenceLimits.pageSize,
                        offset,
                      },
                    })
                    .pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));

                  return yield* response.json;
                },
                Effect.timeout("60 seconds"),
                Effect.mapError((cause) => new ScreenpipeError({ cause }))
              )
            ),
          getRecordedActivitySummary: Effect.fn(
            "ScreenpipeClient.getRecordedActivitySummary"
          )(
            function* (query) {
              const response = yield* httpClient
                .get("/activity-summary", {
                  urlParams: {
                    start_time: DateTime.formatIso(query.start),
                    end_time: DateTime.formatIso(query.end),
                    include_guidance: false,
                    include_memories: false,
                    include_recording: false,
                    include_snippets: false,
                  },
                })
                .pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));

              return yield* response.json.pipe(
                Effect.flatMap(
                  Schema.decodeUnknownEffect(ScreenpipeActivitySummary)
                ),
                Effect.map(toRecordedActivitySummary)
              );
            },
            Effect.mapError((cause) => new ScreenpipeError({ cause }))
          ),
        });
      })
    );
}
