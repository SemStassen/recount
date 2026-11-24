import { describe, expect, it } from "@effect/vitest";

import { AppRpcs } from "#rpc/index.ts";
import {
  SessionRpcMiddleware,
  WorkspaceRpcMiddleware,
} from "#rpc/middleware.ts";

const accessKeys = new Set<string>([
  SessionRpcMiddleware.key,
  WorkspaceRpcMiddleware.key,
]);

describe("invitation RPC access", () => {
  it.each([
    ["workspace-invitation/get", []],
    [
      "workspace-invitation/AcceptWorkspaceInvitation",
      [SessionRpcMiddleware.key],
    ],
    [
      "workspace-invitation/RevokeWorkspaceInvitation",
      [SessionRpcMiddleware.key, WorkspaceRpcMiddleware.key],
    ],
  ] as const)("guards %s with exactly this access", (tag, keys) => {
    expect(
      new Set(
        [...(AppRpcs.requests.get(tag)?.middlewares ?? [])].flatMap(({ key }) =>
          accessKeys.has(key) ? [key] : []
        )
      )
    ).toStrictEqual(new Set(keys));
  });
});
