import { Effect, Path } from "effect";
import { net, protocol } from "electron";

import {
  productionApiDomain,
  productionWebDomain,
} from "../../../../../deployment/domains.ts";

export const bundledRendererOrigin = `https://${productionWebDomain}`;

// Electron supplies this browser-owned field on protocol requests, but its
// protocol.handle signature currently types only the standard Request fields.
type RendererRequest = Request &
  Pick<Electron.ProtocolRequest, "initiatorOrigin">;

const isBundledBackendRequest = (request: RendererRequest): boolean =>
  new URL(request.url).origin === `https://${productionApiDomain}` &&
  request.initiatorOrigin === bundledRendererOrigin;

/** Protocol interception happens before Chromium adds the CORS Origin header. */
export const bundledBackendHeaders = (request: RendererRequest): Headers => {
  const headers = new Headers(request.headers);
  const origin = headers.get("origin");

  if (
    isBundledBackendRequest(request) &&
    (origin === null || origin === "null")
  ) {
    headers.set("origin", bundledRendererOrigin);
  }

  return headers;
};

/** Resolve only generated assets; all application routes use the bundled SPA. */
export const bundledRendererFile = (pathname: string): string | undefined => {
  if (pathname.startsWith("/assets/")) {
    return /^\/assets\/[\w.-]+$/u.test(pathname)
      ? pathname.slice(1)
      : undefined;
  }

  return "index.html";
};

/** Keep the existing backend's same-site cookie and trusted-origin contract. */
export const mountBundledRenderer = Effect.gen(function* () {
  const path = yield* Path.Path;
  const directory = path.join(import.meta.dirname, "../renderer/");
  // This absolute directory is package-owned; an invalid path is a broken build invariant.
  const directoryUrl = yield* path.toFileUrl(directory).pipe(Effect.orDie);

  yield* Effect.acquireRelease(
    Effect.sync(() => {
      protocol.handle("https", async (request) => {
        const url = new URL(request.url);

        if (url.origin !== bundledRendererOrigin) {
          return await net.fetch(request, {
            headers: bundledBackendHeaders(request),
            // The main-process request has no browser origin for "same-origin".
            credentials: isBundledBackendRequest(request)
              ? "include"
              : request.credentials,
            bypassCustomProtocolHandlers: true,
          });
        }

        const file = bundledRendererFile(url.pathname);

        if (file === undefined || request.method !== "GET") {
          return new Response(null, { status: 404 });
        }

        return await net.fetch(new URL(file, directoryUrl).href);
      });
    }),
    () =>
      Effect.sync(() => {
        protocol.unhandle("https");
      })
  );
});
