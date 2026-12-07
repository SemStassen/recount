import {
  AuthorizationError,
  requirePermission,
  WorkspaceActor,
  WorkspaceActorAuthorization,
} from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";
import {
  OauthGrantRpcMiddleware,
  SessionRpcMiddleware,
  WorkspaceRpcMiddleware,
} from "@recount/protocol/rpc/middleware";
import {
  oauthGrantQueryRpcPermissions,
  oauthGrantSyncCommand,
} from "@recount/protocol/rpc/oauth-grant-access";
import type { SyncPushPayload, SyncRpcs } from "@recount/protocol/rpc/sync";
import { Effect, Layer, Option } from "effect";
import { Headers } from "effect/http";
import { HttpApiError } from "effect/http-api";
import type { Rpc, RpcGroup } from "effect/rpc";

import {
  OauthAccessTokenVerifier,
  OauthConsentResolver,
  WorkspaceMemberResolver,
} from "#auth";

const syncPushTag = "sync/push" satisfies Rpc.Tag<
  RpcGroup.Rpcs<typeof SyncRpcs>
>;

interface DoorRequest {
  readonly rpc: Rpc.AnyWithProps;
  readonly payload: unknown;
}

/** The RPC server decodes each payload with the schema of its RPC before middleware runs, so the tag decides the payload type. */
const isSyncPush = (
  request: DoorRequest
): request is DoorRequest & {
  readonly payload: typeof SyncPushPayload.Type;
} => request.rpc._tag === syncPushTag;

/** A grant may push only the Sync Commands on its list. The door then requires no permission, because the dispatcher checks each Command's own access. */
const grantedSyncPushPermissions = ({
  commands,
}: typeof SyncPushPayload.Type): Option.Option<
  ReadonlyArray<WorkspacePermission>
> =>
  commands.every((command) =>
    Option.isSome(oauthGrantSyncCommand(command._tag))
  )
    ? Option.some([])
    : Option.none();

const oauthGrantRpcMiddlewareLayer = Layer.effect(
  OauthGrantRpcMiddleware,
  Effect.gen(function* () {
    const oauthAccessTokenVerifier = yield* OauthAccessTokenVerifier;
    const workspaceMemberResolver = yield* WorkspaceMemberResolver;
    const oauthConsentResolver = yield* OauthConsentResolver;

    return OauthGrantRpcMiddleware.of(
      Effect.fn("OauthGrantRpcMiddleware.provideWorkspaceActor")(
        function* (effect, request) {
          if (request.rpc.middlewares.has(SessionRpcMiddleware)) {
            return yield* new HttpApiError.Unauthorized();
          }

          const maybeAccessToken = yield* oauthAccessTokenVerifier.verify(
            Option.getOrUndefined(Headers.get(request.headers, "authorization"))
          );

          if (Option.isNone(maybeAccessToken)) {
            return yield* new HttpApiError.Unauthorized();
          }

          const accessToken = maybeAccessToken.value;

          const maybePermissions = isSyncPush(request)
            ? grantedSyncPushPermissions(request.payload)
            : oauthGrantQueryRpcPermissions(request.rpc._tag);

          if (Option.isNone(maybePermissions)) {
            return yield* new AuthorizationError();
          }

          const permissions = maybePermissions.value;

          const maybeScopes =
            yield* oauthConsentResolver.capScopes(accessToken);

          if (Option.isNone(maybeScopes)) {
            return yield* new HttpApiError.Unauthorized();
          }

          const workspaceMember = yield* workspaceMemberResolver.resolve({
            userId: accessToken.userId,
            workspaceId: accessToken.workspaceId,
          });

          const workspaceActor = WorkspaceActor.of({
            ...workspaceMember,
            authorization: WorkspaceActorAuthorization.cases.OauthGrant.make({
              scopes: maybeScopes.value,
              clientId: accessToken.clientId,
            }),
            surface: "mcp",
          });

          yield* Effect.forEach(
            permissions,
            (permission) => requirePermission(workspaceActor, permission),
            { concurrency: 1, discard: true }
          );

          return yield* Effect.provideService(
            effect,
            WorkspaceActor,
            workspaceActor
          );
        }
      )
    );
  })
);

/** `OauthGrantRpcMiddleware` runs first and provides the actor, so the group's own middleware keeps it. */
const workspaceRpcMiddlewareLayer = Layer.succeed(
  WorkspaceRpcMiddleware,
  WorkspaceRpcMiddleware.of((effect) =>
    Effect.flatMap(
      Effect.serviceOption(WorkspaceActor),
      Option.match({
        onNone: () => Effect.fail(new HttpApiError.Unauthorized()),
        onSome: (workspaceActor) =>
          Effect.provideService(effect, WorkspaceActor, workspaceActor),
      })
    )
  )
);

/** An OAuth grant is never a User session. */
const sessionRpcMiddlewareLayer = Layer.succeed(
  SessionRpcMiddleware,
  SessionRpcMiddleware.of(() => Effect.fail(new HttpApiError.Unauthorized()))
);

/** The authentication of the `mcp` door: an OAuth access token, limited by the grant table. The door sets the `mcp` Surface; nothing in the request can. */
export const mcpDoorRpcMiddlewareLayer = Layer.mergeAll(
  oauthGrantRpcMiddlewareLayer,
  workspaceRpcMiddlewareLayer,
  sessionRpcMiddlewareLayer
);
