import type { ActionCommand, ActionCommands } from "@recount/domain/action";
import type { CommandEnvelopeOf } from "@recount/domain/command";
import { FileRpcs } from "@recount/protocol/rpc/file";
import { ImportRpcs } from "@recount/protocol/rpc/import";
import { IntegrationRpcs } from "@recount/protocol/rpc/integration";
import { RpcErrorBoundaryMiddleware } from "@recount/protocol/rpc/middleware";
import { SupportRpcs } from "@recount/protocol/rpc/support";
import { WorkspaceInvitationManagementRpcs } from "@recount/protocol/rpc/workspace-invitation-management";
import { WorkspaceMemberRpcs } from "@recount/protocol/rpc/workspace-member";
import { Context, Effect, Layer } from "effect";
import type { Headers } from "effect/http";
import { RpcClient } from "effect/rpc";
import type { Rpc, RpcClientError, RpcGroup } from "effect/rpc";

import { protocolHttpLayer } from "#runtime/app-rpc-client.ts";

const fileRpcs = FileRpcs.middleware(RpcErrorBoundaryMiddleware);
const importRpcs = ImportRpcs.middleware(RpcErrorBoundaryMiddleware);
const integrationRpcs = IntegrationRpcs.middleware(RpcErrorBoundaryMiddleware);
const supportRpcs = SupportRpcs.middleware(RpcErrorBoundaryMiddleware);

const workspaceInvitationRpcs = WorkspaceInvitationManagementRpcs.middleware(
  RpcErrorBoundaryMiddleware
);

const workspaceMemberRpcs = WorkspaceMemberRpcs.middleware(
  RpcErrorBoundaryMiddleware
);

type ActionRpc =
  | RpcGroup.Rpcs<typeof fileRpcs>
  | RpcGroup.Rpcs<typeof importRpcs>
  | RpcGroup.Rpcs<typeof integrationRpcs>
  | RpcGroup.Rpcs<typeof supportRpcs>
  | RpcGroup.Rpcs<typeof workspaceInvitationRpcs>
  | RpcGroup.Rpcs<typeof workspaceMemberRpcs>;

// Keyed by tag, so a generic tag indexes one RPC; `Rpc.ExtractTag` would resolve to all of them.
type ActionRpcs = { readonly [R in ActionRpc as R["_tag"]]: R };

/**
 * The tags of the RPCs that send an Action Command in its envelope. Each indexes `ActionCommands`
 * below and each Action Command's tag indexes `ActionRpcs`, so a Command without its RPC, or an RPC
 * whose Command `@recount/domain/action` does not register, does not compile.
 */
type ActionCommandTag = Extract<
  ActionRpc,
  {
    readonly payloadSchema: {
      readonly fields: { readonly command: { readonly lane: "action" } };
    };
  }
>["_tag"];

export type ActionSuccess<Tag extends ActionCommandTag> = Rpc.Success<
  ActionRpcs[Tag]
>;

export type ActionFailure<Tag extends ActionCommandTag> =
  | Rpc.Error<ActionRpcs[Tag]>
  | RpcClientError.RpcClientError;

interface ActionCallOptions {
  readonly headers: Headers.Input;
}

/** One RPC call for each Action Command, under its tag. */
type ActionHandlers = {
  readonly [Tag in ActionCommandTag]: (
    envelope: CommandEnvelopeOf<ActionCommands[Tag]["Type"]>,
    options: ActionCallOptions
  ) => Effect.Effect<ActionSuccess<Tag>, ActionFailure<Tag>>;
};

interface ActionCommandClientShape {
  readonly send: <Command extends ActionCommand>(
    envelope: CommandEnvelopeOf<Command>,
    options: ActionCallOptions
  ) => Effect.Effect<
    ActionSuccess<Command["_tag"]>,
    ActionFailure<Command["_tag"]>
  >;
}

/** Sends each Action Command in its envelope as its own RPC, through one client per capability. */
export class ActionCommandClient extends Context.Service<
  ActionCommandClient,
  ActionCommandClientShape
>()("@recount/app-ui/ActionCommandClient") {
  static readonly layer = Layer.effect(
    ActionCommandClient,
    Effect.gen(function* () {
      const handlers: ActionHandlers = {
        ...(yield* RpcClient.make(fileRpcs)),
        ...(yield* RpcClient.make(importRpcs)),
        ...(yield* RpcClient.make(integrationRpcs)),
        ...(yield* RpcClient.make(supportRpcs)),
        ...(yield* RpcClient.make(workspaceInvitationRpcs)),
        ...(yield* RpcClient.make(workspaceMemberRpcs)),
      };

      const sendTagged = <Tag extends ActionCommandTag>(
        tag: Tag,
        envelope: CommandEnvelopeOf<ActionCommands[Tag]["Type"]>,
        options: ActionCallOptions
      ) => handlers[tag](envelope, options);

      return ActionCommandClient.of({
        send: <Command extends ActionCommand>(
          envelope: CommandEnvelopeOf<Command>,
          options: ActionCallOptions
        ) =>
          sendTagged<Command["_tag"]>(envelope.command._tag, envelope, options),
      });
    })
  ).pipe(Layer.provide(protocolHttpLayer));
}
