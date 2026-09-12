import type { ActivitySummaryQuery } from "@recount/interface/platform";
import { ActivitySummary } from "@recount/interface/platform";
import { Context, Effect, Layer, Schema } from "effect";
import { HttpClient, HttpClientResponse } from "effect/unstable/http";

import type { paths } from "../../generated/screenpipe/api.gen.ts";
import { ScreenpipeError } from "./errors.ts";
import { ScreenpipeActivitySummary } from "./schema.ts";
import type { ScreenpipeActivitySummaryQuery } from "./schema.ts";

interface ScreenpipeClientOptions {
  readonly baseUrl: URL;
  readonly apiKey: string;
}

interface ScreenpipeClientShape {
  readonly getHealth: () => Effect.Effect<void, ScreenpipeError>;
  readonly getActivitySummary: (
    query?: ActivitySummaryQuery
  ) => Effect.Effect<ActivitySummary, ScreenpipeError>;
}

export class ScreenpipeClient extends Context.Service<
  ScreenpipeClient,
  ScreenpipeClientShape
>()("@recount/desktop/ScreenpipeClient") {
  static readonly layer = (clientOptions: ScreenpipeClientOptions) =>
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
              const response = yield* httpClient
                .get(
                  new URL(
                    "/activity-summary" satisfies keyof paths,
                    clientOptions.baseUrl
                  ),
                  {
                    urlParams: {
                      ...(query?.start === undefined
                        ? {}
                        : { start_time: query.start }),
                      ...(query?.end === undefined
                        ? {}
                        : { end_time: query.end }),
                      include_guidance: false,
                      include_memories: false,
                      include_recording: false,
                      include_snippets: false,
                    } satisfies ScreenpipeActivitySummaryQuery,
                    headers: {
                      Authorization: `Bearer ${clientOptions.apiKey}`,
                    },
                  }
                )
                .pipe(Effect.flatMap(HttpClientResponse.filterStatusOk));

              // @ts-expect-error Effect's JSON type does not like being narrowed here
              const result: paths["/activity-summary"]["get"]["responses"]["200"]["content"]["application/json"] =
                yield* response.json;

              const summary = yield* Schema.decodeUnknownEffect(
                ScreenpipeActivitySummary
              )(result);

              return ActivitySummary.make({
                apps: summary.apps.map((app) => ({
                  name: app.name,
                })),
              });
            }).pipe(Effect.mapError((e) => new ScreenpipeError({ cause: e }))),
        });
      })
    );
}
