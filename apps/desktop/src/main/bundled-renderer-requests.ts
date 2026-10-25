import {
  productionApiDomain,
  productionWebDomain,
} from "@recount/deployment/domains";

export const bundledRendererOrigin = `https://${productionWebDomain}`;

// Electron supplies this browser-owned field on protocol requests, but its
// protocol.handle signature currently types only the standard Request fields.
type RendererRequest = Request &
  Pick<Electron.ProtocolRequest, "initiatorOrigin">;

export const isBundledBackendRequest = (request: RendererRequest): boolean =>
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
