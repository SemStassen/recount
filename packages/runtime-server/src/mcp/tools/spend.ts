import {
  CreateSpendCommand,
  DeleteSpendCommand,
  SpendAllocation,
  UpdateSpendCommand,
} from "@recount/domain/spend";
import { Effect, Schema, Struct } from "effect";
import { Tool } from "effect/ai";

import { SpendQueries } from "#capabilities/spend";

import {
  dispatchSyncCommand,
  IdempotencyKeyParameter,
} from "../mcp-command-dispatch.ts";
import {
  makeMcpToolDefinition,
  makeMcpToolDefinitionFromCommand,
  readAnnotations,
  createAnnotations,
  updateAnnotations,
  destructiveAnnotations,
  deletedSuccess,
} from "../mcp-tool-definition.ts";

export const spendTools = {
  list_spends: makeMcpToolDefinition({
    name: "list_spends",
    title: "List Spends",
    description:
      "List all Spend records and their Project Spend Shares (Admin or Owner).",
    permissions: ["spend:read", "billing:read"],
    annotations: readAnnotations,
    parameters: Tool.EmptyParams,
    success: Schema.Struct({ spends: Schema.Array(SpendAllocation) }),
    run: Effect.fnUntraced(function* () {
      const spendQueries = yield* SpendQueries;
      const spends = yield* spendQueries.list;

      return { spends };
    }),
  }),

  create_spend: makeMcpToolDefinition({
    name: "create_spend",
    title: "Create Spend",
    description:
      "Record a Spend entry for a Project or Workspace Member (Admin or Owner).",
    permissions: CreateSpendCommand.access.permissions,
    annotations: createAnnotations,
    parameters: Schema.Struct({
      target: CreateSpendCommand.fields.target,
      period: CreateSpendCommand.fields.period,
      amount: CreateSpendCommand.fields.amount,
      vendor: CreateSpendCommand.fields.vendor,
      notes: Schema.optionalKey(CreateSpendCommand.fields.notes),
      idempotencyKey: IdempotencyKeyParameter,
    }),
    success: CreateSpendCommand.success,
    run: Effect.fnUntraced(function* (params) {
      const command = yield* CreateSpendCommand.makeEffect(
        Struct.omit(params, ["idempotencyKey"])
      ).pipe(Effect.orDie);

      return yield* dispatchSyncCommand(
        CreateSpendCommand,
        command,
        params.idempotencyKey
      );
    }),
  }),

  update_spend: makeMcpToolDefinitionFromCommand(UpdateSpendCommand, {
    name: "update_spend",
    title: "Update Spend",
    description: "Update an existing Spend entry (Admin or Owner).",
    annotations: updateAnnotations,
  }),

  delete_spend: makeMcpToolDefinitionFromCommand(DeleteSpendCommand, {
    name: "delete_spend",
    title: "Delete Spend",
    description: "Permanently delete a Spend entry (Admin or Owner).",
    annotations: destructiveAnnotations,
    mapSuccess: deletedSuccess,
  }),
} as const;
