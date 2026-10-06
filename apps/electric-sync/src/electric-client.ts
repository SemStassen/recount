import { ELECTRIC_PROTOCOL_QUERY_PARAMS } from "@electric-sql/client";
import { HttpUrlString, WorkspaceActor } from "@recount/kernel";
import { Config, Context, Duration, Effect, Layer, Schema } from "effect";
import { HttpClient } from "effect/unstable/http";

import { getShape } from "./shapes/registry.ts";
import type { ShapeName } from "./shapes/registry.ts";

const ElectricConfig = Config.all({
  electricUrl: Config.schema(HttpUrlString, "ELECTRIC_URL"),
});

const UPSTREAM_SNAPSHOT_TIMEOUT = Duration.seconds(30);

const isLiveRequest = (clientParams: URLSearchParams): boolean => {
  const live = clientParams.get("live");

  return live !== null && live !== "false";
};

interface ElectricClientShape {
  readonly fetchShape: (params: {
    readonly shape: ShapeName;
    readonly clientParams: URLSearchParams;
  }) => Effect.Effect<
    ElectricShapeResponse,
    ElectricUnavailableError,
    WorkspaceActor
  >;
}

export class ElectricUnavailableError extends Schema.TaggedError<ElectricUnavailableError>()(
  "electric-sync/ElectricUnavailableError",
  { cause: Schema.Defect() }
) {}

export interface ElectricShapeResponse {
  readonly status: number;
  readonly headers: Record<string, string>;
  readonly body: string;
}

export class ElectricClient extends Context.Service<
  ElectricClient,
  ElectricClientShape
>()("@recount/electric-sync/ElectricClient") {
  static readonly layer = Layer.effect(
    ElectricClient,
    Effect.gen(function* () {
      const config = yield* ElectricConfig;
      const client = yield* HttpClient.HttpClient;

      return ElectricClient.of({
        fetchShape: ({ shape, clientParams }) =>
          Effect.gen(function* () {
            const actor = yield* WorkspaceActor;
            const definition = getShape(shape);
            const predicate = definition.where(actor);
            const url = new URL("/v1/shape", config.electricUrl);

            url.searchParams.set("table", definition.table);
            url.searchParams.set("columns", definition.columns.join(","));
            url.searchParams.set("where", predicate.text);

            for (const [index, value] of predicate.params.entries()) {
              url.searchParams.set(`params[${index + 1}]`, value);
            }

            for (const key of ELECTRIC_PROTOCOL_QUERY_PARAMS) {
              const value = clientParams.get(key);

              if (value !== null) {
                url.searchParams.set(key, value);
              }
            }

            // Electric live requests long-poll for roughly 20 seconds. Only the
            // finite snapshot and catch-up requests need a proxy-side deadline.
            const fetchShape = client.get(url.toString()).pipe(
              Effect.flatMap((response) =>
                response.text.pipe(
                  Effect.map((body) => ({
                    status: response.status,
                    headers: { ...response.headers },
                    body,
                  }))
                )
              )
            );

            return yield* (
              isLiveRequest(clientParams)
                ? fetchShape
                : fetchShape.pipe(Effect.timeout(UPSTREAM_SNAPSHOT_TIMEOUT))
            ).pipe(
              // Map expected transport and timeout failures only. Defects and
              // interruption retain their normal Effect semantics.
              Effect.mapError(
                (cause) => new ElectricUnavailableError({ cause })
              )
            );
          }),
      });
    })
  );
}
