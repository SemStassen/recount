import { Effect } from "effect";
import { AtomRegistry } from "effect/reactivity";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  revokeOtherSessionsRequest,
  revokeSessionRequest,
} from "../../src/atoms/session.ts";
import { AuthClient } from "../../src/runtime/auth-client.ts";

const fetch = vi.hoisted(() => {
  const mockedFetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal("fetch", mockedFetch);

  return mockedFetch;
});

const sessionToken = "test-session-token";

describe("session settings", () => {
  beforeEach(() => fetch.mockReset());

  afterAll(() => vi.unstubAllGlobals());

  it("revokes the selected session directly with its token", async () => {
    fetch.mockResolvedValueOnce(Response.json({ status: true }));

    await Effect.runPromise(
      revokeSessionRequest(sessionToken).pipe(
        Effect.provide([AuthClient.layer, AtomRegistry.layer])
      )
    );

    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      new URL("http://localhost:3001/api/auth/revoke-session"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ token: sessionToken }),
      })
    );
  });

  it("does not report success when the auth server leaves the session active", async () => {
    fetch.mockResolvedValueOnce(Response.json({ status: false }));

    const error = await Effect.runPromise(
      revokeSessionRequest(sessionToken).pipe(
        Effect.flip,
        Effect.provide([AuthClient.layer, AtomRegistry.layer])
      )
    );

    expect(error._tag).toBe("AuthClientError");
  });

  it("revokes other sessions through the endpoint that preserves the current session", async () => {
    fetch.mockResolvedValueOnce(Response.json({ status: true }));

    await Effect.runPromise(
      revokeOtherSessionsRequest().pipe(
        Effect.provide([AuthClient.layer, AtomRegistry.layer])
      )
    );

    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      new URL("http://localhost:3001/api/auth/revoke-other-sessions"),
      expect.objectContaining({ method: "POST" })
    );
  });

  it("does not report success when other sessions remain active", async () => {
    fetch.mockResolvedValueOnce(Response.json({ status: false }));

    const error = await Effect.runPromise(
      revokeOtherSessionsRequest().pipe(
        Effect.flip,
        Effect.provide([AuthClient.layer, AtomRegistry.layer])
      )
    );

    expect(error._tag).toBe("AuthClientError");
  });
});
