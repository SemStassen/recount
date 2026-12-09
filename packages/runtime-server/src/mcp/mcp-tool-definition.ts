import type { SyncCommand } from "@recount/domain/command";
import { requiredOauthScope, WorkspaceActor } from "@recount/kernel";
import type { WorkspacePermission } from "@recount/kernel";
import type { Array } from "effect";
import { Effect, Option, Schema, Struct } from "effect";
import { Tool } from "effect/ai";

import {
  dispatchSyncCommand,
  IdempotencyKeyParameter,
} from "./mcp-command-dispatch.ts";
import { McpToolError } from "./mcp-tool-errors.ts";
import type { McpToolDomainError } from "./mcp-tool-errors.ts";

interface McpToolAnnotations {
  readonly isReadonly: boolean;
  readonly isDestructive: boolean;
  readonly isIdempotent: boolean;
}

interface McpToolDefinition<
  Name extends string,
  Parameters extends Schema.Top & { readonly DecodingServices: never },
  Success extends Schema.Top & { readonly EncodingServices: never },
  R,
> {
  readonly name: Name;
  readonly title: string;
  readonly description: string;
  readonly permissions: Array.NonEmptyReadonlyArray<WorkspacePermission>;
  readonly annotations: McpToolAnnotations;
  readonly parameters: Parameters;
  readonly success: Success;
  readonly run: (
    params: Parameters["Type"]
  ) => Effect.Effect<Success["Type"], McpToolDomainError, R>;
}

export const makeMcpToolDefinition = <
  const Name extends string,
  Parameters extends Schema.Top & { readonly DecodingServices: never },
  Success extends Schema.Top & { readonly EncodingServices: never },
  R,
>(
  definition: McpToolDefinition<Name, Parameters, Success, R>
) => {
  const scope = Option.getOrThrowWith(
    requiredOauthScope(definition.permissions),
    () =>
      new Error(
        `No OAuth scope grants ${definition.permissions.join(", ")} for MCP tool ${definition.name}`
      )
  );

  const tool = Tool.make(definition.name, {
    description: definition.description,
    parameters: definition.parameters,
    success: definition.success,
    failure: McpToolError,
    dependencies: [WorkspaceActor],
  })
    .annotate(Tool.Title, definition.title)
    .annotate(Tool.Readonly, definition.annotations.isReadonly)
    .annotate(Tool.Destructive, definition.annotations.isDestructive)
    .annotate(Tool.Idempotent, definition.annotations.isIdempotent)
    .annotate(Tool.OpenWorld, false);

  return {
    ...definition,
    scope,
    tool,
  };
};

export const readAnnotations: McpToolAnnotations = {
  isReadonly: true,
  isDestructive: false,
  isIdempotent: true,
};

export const createAnnotations: McpToolAnnotations = {
  isReadonly: false,
  isDestructive: false,
  isIdempotent: false,
};

export const updateAnnotations: McpToolAnnotations = {
  isReadonly: false,
  isDestructive: false,
  isIdempotent: true,
};

export const destructiveUpdateAnnotations: McpToolAnnotations = {
  isReadonly: false,
  isDestructive: true,
  isIdempotent: true,
};

export const deleteAnnotations: McpToolAnnotations = {
  isReadonly: false,
  isDestructive: true,
  isIdempotent: true,
};

type McpCommandFields = Record<
  string,
  Schema.Top & { readonly DecodingServices: never }
>;

const IdempotencyKeyField = Schema.Struct({
  idempotencyKey: IdempotencyKeyParameter,
});

interface SyncCommandForMcp<
  Fields extends McpCommandFields,
  Rejection,
  Success extends Schema.Top & {
    readonly DecodingServices: never;
    readonly EncodingServices: never;
  },
>
  extends Schema.Top {
  readonly Type: SyncCommand;
  readonly DecodingServices: never;
  readonly tag: SyncCommand["_tag"];
  readonly fields: Fields;
  readonly access: {
    readonly permissions: Array.NonEmptyReadonlyArray<WorkspacePermission>;
  };
  readonly rejection: Schema.Codec<Rejection, unknown>;
  readonly success: Success;
}

export const makeSyncCommandMcpToolDefinition = <
  const Name extends string,
  const Fields extends McpCommandFields,
  Rejection extends McpToolDomainError,
  Success extends Schema.Top & {
    readonly DecodingServices: never;
    readonly EncodingServices: never;
  },
  MappedSuccess extends Schema.Top & {
    readonly DecodingServices: never;
    readonly EncodingServices: never;
  } = Success,
>(
  command: SyncCommandForMcp<Fields, Rejection, Success>,
  options: {
    readonly name: Name;
    readonly title: string;
    readonly description: string;
    readonly annotations: McpToolAnnotations;
    readonly mapSuccess?: {
      readonly schema: MappedSuccess;
      readonly map: (result: Success["Type"]) => MappedSuccess["Type"];
    };
  }
) => {
  const commandFields: Omit<Fields, "_tag"> = Struct.omit(command.fields, [
    "_tag",
  ]);

  const Parameters = Schema.Struct({
    ...commandFields,
    idempotencyKey: IdempotencyKeyParameter,
  });

  const CommandType = Schema.toType(command);
  const SuccessSchema = options.mapSuccess?.schema ?? command.success;

  return makeMcpToolDefinition({
    name: options.name,
    title: options.title,
    description: options.description,
    annotations: options.annotations,
    permissions: command.access.permissions,
    parameters: Parameters,
    success: SuccessSchema,
    run: Effect.fnUntraced(function* (params) {
      const { idempotencyKey } = yield* Schema.decodeUnknownEffect(
        IdempotencyKeyField
      )(params).pipe(Effect.orDie);

      const syncCommand = yield* Schema.decodeUnknownEffect(CommandType)({
        ...params,
        _tag: command.tag,
      }).pipe(Effect.orDie);

      const result = yield* dispatchSyncCommand(
        command,
        syncCommand,
        idempotencyKey
      );

      return options.mapSuccess === undefined
        ? result
        : options.mapSuccess.map(result);
    }),
  });
};

export const deletedSuccess = {
  schema: Schema.Struct({ deleted: Schema.Literal(true) }),
  map: () => ({ deleted: true as const }),
};
