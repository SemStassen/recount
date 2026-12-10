import { Effect } from "effect";
import { Atom, AtomRegistry } from "effect/reactivity";
import { afterAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";

import {
  listSessionsQuery,
  revokeOtherSessionsRequest,
  revokeSessionRequest,
} from "../../src/atoms/session.ts";
import { AuthClient } from "../../src/runtime/auth-client.ts";
import { appAtomRuntime } from "../../src/runtime/runtime.ts";
import { testAppLayer } from "../harness/test-app-layer.ts";

const fetch = vi.hoisted(() => {
  const mockedFetch = vi.fn<typeof globalThis.fetch>();
  vi.stubGlobal("fetch", mockedFetch);

  return mockedFetch;
});

const session = {
  id: "other-session",
  userId: "user",
  token: "test-session-token",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
  expiresAt: "2026-12-30T10:00:00.000Z",
  ipAddress: "192.0.2.1",
  userAgent: "Test browser",
};

describe("session settings", () => {
  beforeEach(() => fetch.mockReset());

  afterAll(() => vi.unstubAllGlobals());

  it("keeps session tokens out of the page query", async () => {
    fetch.mockResolvedValueOnce(Response.json([session]));

    const registry = AtomRegistry.make({
      initialValues: [
        Atom.initialValue(appAtomRuntime.layer, testAppLayer(AuthClient.layer)),
      ],
    });

    try {
      const sessions = await Effect.runPromise(
        AtomRegistry.getResult(registry, listSessionsQuery)
      );

      expect(sessions).toHaveLength(1);
      expect(sessions[0]).toMatchObject({
        id: session.id,
        ipAddress: session.ipAddress,
        userAgent: session.userAgent,
      });
      expect(sessions[0]).not.toHaveProperty("token");
      expect(JSON.stringify(sessions)).not.toContain(session.token);
    } finally {
      registry.dispose();
    }
  });

  it("resolves the selected session id before sending its token to revoke", async () => {
    fetch.mockResolvedValueOnce(Response.json([session]));
    fetch.mockResolvedValueOnce(Response.json({ status: true }));

    await Effect.runPromise(
      revokeSessionRequest(session.id).pipe(
        Effect.provide([AuthClient.layer, AtomRegistry.layer])
      )
    );

    expect(fetch).toHaveBeenNthCalledWith(
      2,
      new URL("http://localhost:3001/api/auth/revoke-session"),
      expect.objectContaining({
        method: "POST",
        body: JSON.stringify({ token: session.token }),
      })
    );
  });

  it("does not report success when the auth server leaves the session active", async () => {
    fetch.mockResolvedValueOnce(Response.json([session]));
    fetch.mockResolvedValueOnce(Response.json({ status: false }));

    const error = await Effect.runPromise(
      revokeSessionRequest(session.id).pipe(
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
