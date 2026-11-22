import { describe, expect, it } from "@effect/vitest";
import { AppRpcs } from "@recount/protocol/rpc";
import {
  SessionRpcMiddleware,
  WorkspaceRpcMiddleware,
} from "@recount/protocol/rpc/middleware";

describe("invitation RPC access", () => {
  it("allows anonymous invitation previews", () => {
    const preview = AppRpcs.requests.get("workspace-invitation/get");

    expect(preview).toBeDefined();

    const middlewareKeys = [...(preview?.middlewares ?? [])].map(
      (middleware) => middleware.key
    );

    expect(middlewareKeys).not.toContain(SessionRpcMiddleware.key);
    expect(middlewareKeys).not.toContain(WorkspaceRpcMiddleware.key);
  });

  it("keeps acceptance session-protected and management workspace-protected", () => {
    const acceptance = AppRpcs.requests.get("workspace-invitation/accept");
    const revocation = AppRpcs.requests.get("workspace-invitation/revoke");

    const acceptanceMiddlewareKeys = [...(acceptance?.middlewares ?? [])].map(
      (middleware) => middleware.key
    );

    const revocationMiddlewareKeys = [...(revocation?.middlewares ?? [])].map(
      (middleware) => middleware.key
    );

    expect(acceptanceMiddlewareKeys).toContain(SessionRpcMiddleware.key);
    expect(revocationMiddlewareKeys).toContain(SessionRpcMiddleware.key);
    expect(revocationMiddlewareKeys).toContain(WorkspaceRpcMiddleware.key);
  });
});
