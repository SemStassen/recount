import { describe, expect, it } from "@effect/vitest";

import {
  bundledBackendHeaders,
  bundledRendererFile,
  bundledRendererOrigin,
} from "./bundled-renderer-requests.ts";

const backendRequest = (
  url: string,
  initiatorOrigin: string | undefined,
  origin?: string,
  referrer = ""
) =>
  Object.assign(
    new Request(url, {
      referrer,
      headers: origin === undefined ? {} : { origin },
    }),
    initiatorOrigin === undefined ? {} : { initiatorOrigin }
  );

describe("bundled renderer", () => {
  it("limits bundled file access to generated assets and the SPA", () => {
    expect(bundledRendererFile("/workspace/settings")).toBe("index.html");
    expect(bundledRendererFile("/assets/app-123.js")).toBe("assets/app-123.js");
    expect(bundledRendererFile("/assets/../package.json")).toBeUndefined();
    expect(bundledRendererFile("/assets/%2e%2e%2fsecret")).toBeUndefined();
    expect(bundledRendererFile("/assets/nested/file.js")).toBeUndefined();
  });

  it("supplies the bundled origin only to its backend from a trusted initiator", () => {
    const backend = "https://client-api.recount.dev/api/auth/get-session";
    expect(
      bundledBackendHeaders(backendRequest(backend, bundledRendererOrigin)).get(
        "origin"
      )
    ).toBe(bundledRendererOrigin);
    expect(
      bundledBackendHeaders(
        backendRequest(backend, "https://example.com/")
      ).has("origin")
    ).toBe(false);
    expect(
      bundledBackendHeaders(
        backendRequest("https://example.com/", bundledRendererOrigin)
      ).has("origin")
    ).toBe(false);
    expect(
      bundledBackendHeaders(
        backendRequest(backend, bundledRendererOrigin, "https://example.com")
      ).get("origin")
    ).toBe("https://example.com");

    for (const initiator of [undefined, "null", "https://example.com"]) {
      expect(
        bundledBackendHeaders(
          backendRequest(backend, initiator, undefined, bundledRendererOrigin)
        ).has("origin")
      ).toBe(false);
    }
  });
});
