import type { WorkspaceId } from "@recount/kernel";
import { Effect, Layer } from "effect";
import { Atom } from "effect/reactivity";

import { AppRpcClient } from "#runtime/app-rpc-client.ts";
import { appAtomRuntime } from "#runtime/atom-runtime.ts";

import { CommandOutbox } from "./command-outbox.ts";
import type { WorkspaceCommandSchema } from "./command-outbox.ts";

export const commandOutboxLayer = CommandOutbox.layer.pipe(
  Layer.provideMerge(AppRpcClient.layer)
);

export const commandRuntime = appAtomRuntime(commandOutboxLayer);

/**
 * Sends a made Command of a Workspace now and answers its result. The outbox refreshes every query
 * of the Workspace once the Command applies.
 */
export const commandMutation = <Command extends WorkspaceCommandSchema>(
  schema: Command
) =>
  Atom.family((workspaceId: WorkspaceId) =>
    commandRuntime.fn((command: Command["Type"]) =>
      CommandOutbox.pipe(
        Effect.flatMap((commandOutbox) =>
          commandOutbox.send(workspaceId, schema, command)
        )
      )
    )
  );
