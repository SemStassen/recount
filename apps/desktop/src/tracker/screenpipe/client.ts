import type { ActivitySummaryQuery } from "@recount/interface/platform";
import { ActivitySummary } from "@recount/interface/platform";
import { Context, DateTime, Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/unstable/http";

import { ScreenpipeError } from "./errors.ts";
import type { paths } from "./generated/api.gen.ts";
import type { ScreenpipeActivitySummaryQuery } from "./schema.ts";

type ActivitySummaryResponse =
  paths["/activity-summary"]["get"]["responses"]["200"]["content"]["application/json"];

interface ScreenpipeClientShape {
  readonly getHealth: () => Effect.Effect<void, ScreenpipeError>;
  readonly getActivitySummary: (
    query: ActivitySummaryQuery
  ) => Effect.Effect<ActivitySummary, ScreenpipeError>;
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

        return ScreenpipeClient.of({
          getHealth: () =>
            Effect.gen(function* () {
              yield* httpClient
                .get(
                  new URL(
                    "/health" satisfies keyof paths,
                    clientOptions.baseUrl
                  ),
                  {
                    headers: {
                      Authorization: `Bearer ${clientOptions.apiKey}`,
                    },
                  }
                )
                .pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));
            }).pipe(Effect.mapError((e) => new ScreenpipeError({ cause: e }))),

          getActivitySummary: (query) =>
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

              return yield* Schema.decodeEffect(ActivitySummary)(
                // SAFETY: This assertion only connects the generated wire type
                // to the decoder; the decoder validates the JSON before returning it.
                // oxlint-disable-next-line typescript/no-unsafe-type-assertion
                result as ActivitySummaryResponse
              );
            }).pipe(Effect.mapError((e) => new ScreenpipeError({ cause: e }))),
        });
      })
    );
}
