import { WORKSPACE_ID_HEADER } from "@recount/protocol/workspace";
import { Effect } from "effect";
import { HttpRouter, HttpServerResponse } from "effect/unstable/http";
import { HttpApiError } from "effect/unstable/httpapi";

import { ElectricClient } from "../electric-client.ts";
import { isShapeName } from "../shapes/registry.ts";

const REQUEST_URL_BASE = "http://electric-sync.internal";

// @electric-sql/client does not publicly export these response-header constants.
// ShapeStream needs them readable from this credentialed cross-origin response.
export const ELECTRIC_RESPONSE_HEADERS = [
  "electric-handle",
  "electric-offset",
  "electric-schema",
  "electric-cursor",
  "electric-up-to-date",
] as const;

export const shapeResponseHeaders = (
  headers: Record<string, string>
): Record<string, string> => {
  const result = { ...headers };
  delete result["content-encoding"];
  delete result["content-length"];
  // The workspace comes from either the session cookie or this request header.
  // Do not allow an intermediary cache to reuse a workspace-scoped response.
  result["cache-control"] = "no-store";
  result.vary = `Cookie, ${WORKSPACE_ID_HEADER}`;
  return result;
};

export const electricShapeRouterLayer = HttpRouter.use((router) =>
  Effect.gen(function* () {
    const electric = yield* ElectricClient;

    yield* router.add("GET", "/api/sync/shape", (request) =>
      Effect.gen(function* () {
        const clientParams = new URL(request.url, REQUEST_URL_BASE)
          .searchParams;
        const rawShape = clientParams.get("shape");

        if (!isShapeName(rawShape)) {
          return HttpServerResponse.text("Unknown or missing shape", {
            status: 400,
          });
        }

        const upstream = yield* electric.fetchShape({
          shape: rawShape,
          clientParams,
        });

        return HttpServerResponse.raw(upstream.body, {
          status: upstream.status,
          headers: shapeResponseHeaders(upstream.headers),
        });
      }).pipe(
        Effect.catchTag("electric-sync/ElectricUnavailableError", () =>
          Effect.fail(new HttpApiError.ServiceUnavailable())
        )
      )
    );
  })
);
