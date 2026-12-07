import { Effect, Option } from "effect";
import {
  HttpMiddleware,
  HttpServerRequest,
  HttpServerResponse,
} from "effect/http";

interface ClientApiOptions<E, R> {
  readonly coreFetch: (request: Request) => Effect.Effect<Response, E, R>;
  readonly trustedOrigins: ReadonlyArray<string>;
  /** Only in local development, where the core serves uploads at this path. */
  readonly localUploadsPath?: `/${string}`;
}

const segments = String.raw`(?:/[A-Za-z0-9._~-]+)`;

const discoveryPath = new RegExp(String.raw`^/\.well-known${segments}+$`, "u");

// The core's router ignores case and folds slashes, so `/RPC/MCP` or
// `//rpc//mcp` would reach its `mcp` door. Forward only these exact,
// case-sensitive spellings, with no empty or percent-encoded segment.
const forwardedPaths = (localUploadsPath: string | undefined) => [
  /^\/rpc$/u,
  /^\/health$/u,
  new RegExp(String.raw`^/api/auth${segments}+$`, "u"),
  discoveryPath,
  ...(localUploadsPath === undefined
    ? []
    : [new RegExp(String.raw`^${localUploadsPath}${segments}{2}$`, "u")]),
];

/** A client can set these headers. The core reads the client address only from `cf-connecting-ip`, which Cloudflare sets. */
const clientForwardingHeaders = [
  "forwarded",
  "true-client-ip",
  "x-client-ip",
  "x-forwarded-for",
  "x-forwarded-host",
  "x-forwarded-proto",
  "x-real-ip",
];

const cookieCors = (trustedOrigins: ReadonlyArray<string>) =>
  HttpMiddleware.cors({
    allowedOrigins: trustedOrigins,
    allowedMethods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    credentials: true,
  });

/** Open CORS without credentials, for OAuth discovery by clients outside the trusted origins. */
const discoveryCors = HttpMiddleware.cors({
  allowedOrigins: ["*"],
  allowedMethods: ["GET", "HEAD", "POST", "OPTIONS"],
  exposedHeaders: ["WWW-Authenticate"],
  credentials: false,
});

/** The client API: it forwards the requests of the apps to the core unchanged and answers every other path with 404. */
export const clientApiHttpApp = <E, R>({
  coreFetch,
  trustedOrigins,
  localUploadsPath,
}: ClientApiOptions<E, R>) => {
  const allowedPaths = forwardedPaths(localUploadsPath);

  const forward = Effect.gen(function* () {
    const request = yield* HttpServerRequest.toWeb(
      yield* HttpServerRequest.HttpServerRequest
    );

    const headers = new Headers(request.headers);

    for (const header of clientForwardingHeaders) {
      headers.delete(header);
    }

    // The auth routes answer the browser with 302, so the core's redirects go back unfollowed.
    const response = yield* coreFetch(
      new Request(request, { headers, redirect: "manual" })
    );

    const vary = response.headers.get("vary");

    // CORS sets `vary` on the outer response, and that replaces the core's value. Start from the core's value, so CORS appends to it.
    return HttpServerResponse.raw(response, {
      status: response.status,
      ...(vary !== null && { headers: { vary } }),
    });
  }).pipe(
    Effect.catch((error) =>
      Effect.logError("The core did not answer.", error).pipe(
        Effect.as(HttpServerResponse.empty({ status: 502 }))
      )
    )
  );

  const forwardWithCookieCors = cookieCors(trustedOrigins)(forward);
  const forwardWithDiscoveryCors = discoveryCors(forward);

  return Effect.gen(function* () {
    const pathname = HttpServerRequest.toURL(
      yield* HttpServerRequest.HttpServerRequest
    ).pipe(Option.map((url) => url.pathname));

    if (
      !Option.exists(pathname, (path) =>
        allowedPaths.some((allowedPath) => allowedPath.test(path))
      )
    ) {
      return HttpServerResponse.empty({ status: 404 });
    }

    return yield* Option.exists(pathname, (path) => discoveryPath.test(path))
      ? forwardWithDiscoveryCors
      : forwardWithCookieCors;
  });
};
