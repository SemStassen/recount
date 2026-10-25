import { Effect, Path } from "effect";
import { net, protocol } from "electron";

import {
  bundledBackendHeaders,
  bundledRendererFile,
  bundledRendererOrigin,
  isBundledBackendRequest,
} from "./bundled-renderer-requests.ts";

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
