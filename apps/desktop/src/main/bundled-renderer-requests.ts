import {
  productionClientApiDomain,
  productionWebDomain,
} from "@recount/deployment/domains";

export const bundledRendererOrigin = `https://${productionWebDomain}`;

// Electron sets this browser field on protocol requests. The type of its protocol.handle includes
// only the standard Request fields.
type RendererRequest = Request &
  Pick<Electron.ProtocolRequest, "initiatorOrigin">;

export const isBundledBackendRequest = (request: RendererRequest): boolean =>
  new URL(request.url).origin === `https://${productionClientApiDomain}` &&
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

/** Resolve only generated assets. All application routes use the bundled SPA. */
export const bundledRendererFile = (pathname: string): string | undefined => {
  if (pathname.startsWith("/assets/")) {
    return /^\/assets\/[\w.-]+$/u.test(pathname)
      ? pathname.slice(1)
      : undefined;
  }

  return "index.html";
};
