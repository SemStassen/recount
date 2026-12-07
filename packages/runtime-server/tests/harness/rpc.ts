import type { User } from "@recount/domain/identity";
import type { WorkspaceId } from "@recount/kernel";
import { AppRpcs } from "@recount/protocol/rpc";
import { workspaceHeaders } from "@recount/protocol/workspace";
import { Effect, Layer } from "effect";
import { RpcTest } from "effect/rpc";

import { WorkspaceMemberResolver } from "#auth";
import { FileUrls } from "#capabilities/file";
import { statelessCapabilitiesLayer } from "#execution";
import { appRpcHandlersLayer } from "#rpc";
import { appDoorRpcMiddlewareLayer } from "#rpc/app-door";
import { SessionAuthentication } from "#rpc/session-authentication";

import { makeUserActor } from "../fixtures/user-actor.ts";

/**
 * An AppRpcs client over the production handlers and middleware, signed in as `user`. Only the
 * session authentication is replaced, so Workspace access, returned domain errors and the error boundary run
 * as they do behind HTTP.
 */
export const appRpcClientAs = (user: User) =>
  RpcTest.makeClient(AppRpcs).pipe(
    Effect.provide(
      Layer.merge(appRpcHandlersLayer, appDoorRpcMiddlewareLayer).pipe(
        Layer.provide(
          Layer.mergeAll(
            Layer.succeed(
              SessionAuthentication,
              SessionAuthentication.of({
                authenticate: () => Effect.sync(() => makeUserActor(user)),
              })
            ),
            WorkspaceMemberResolver.layer,
            FileUrls.layer({ baseUrl: "https://uploads.test" }),
            statelessCapabilitiesLayer
          )
        )
      )
    )
  );

export const inWorkspace = (workspaceId: WorkspaceId) => ({
  headers: workspaceHeaders(workspaceId),
});
