import type { User } from "@recount/domain/identity";
import type { WorkspaceId } from "@recount/kernel";
import { UserActor } from "@recount/kernel";
import { AppRpcs } from "@recount/protocol/rpc";
import { SessionRpcMiddleware } from "@recount/protocol/rpc/middleware";
import { workspaceIdHeader } from "@recount/protocol/workspace";
import { Effect, Layer } from "effect";
import { RpcTest } from "effect/rpc";

import { WorkspaceActorResolver } from "#auth";
import { FileUrls } from "#capabilities/file";
import { statelessCapabilitiesLayer } from "#execution";
import { appRpcHandlersLayer } from "#rpc";

import { makeUserActor } from "../fixtures/user-actor.ts";

/**
 * An AppRpcs client over the production handlers and middleware, signed in as `user`. Only the
 * session middleware is replaced, so Workspace access, returned domain errors and the error boundary run
 * as they do behind HTTP.
 */
export const appRpcClientAs = (user: User) =>
  RpcTest.makeClient(AppRpcs).pipe(
    Effect.provide(
      Layer.mergeAll(
        appRpcHandlersLayer,
        Layer.succeed(
          SessionRpcMiddleware,
          SessionRpcMiddleware.of((effect) =>
            effect.pipe(Effect.provideService(UserActor, makeUserActor(user)))
          )
        )
      ).pipe(
        Layer.provide(
          Layer.mergeAll(
            WorkspaceActorResolver.layer,
            FileUrls.layer({ baseUrl: "https://uploads.test" }),
            statelessCapabilitiesLayer
          )
        )
      )
    )
  );

export const inWorkspace = (workspaceId: WorkspaceId) => ({
  headers: { [workspaceIdHeader]: workspaceId },
});
