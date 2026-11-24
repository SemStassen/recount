import {
  generateUuid,
  workspaceMembersWith,
  SpendId,
  WorkspaceCommand,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { ProjectNotFoundError } from "#project";
import { WorkspaceMemberNotFoundError } from "#workspace-member";

import { SpendNotFoundError } from "./spend-errors.ts";
import { Spend, SpendPatch } from "./spend.ts";

export const CreateSpendCommand = WorkspaceCommand(
  "spend/CreateSpend",
  {
    spendId: SpendId.pipe(
      Schema.withConstructorDefault(
        Effect.sync(() => SpendId.make(generateUuid()))
      )
    ),
    target: Spend.fields.target,
    period: Spend.fields.period,
    amount: Spend.fields.amount,
    vendor: Spend.fields.vendor,
    notes: Spend.fields.notes.pipe(
      Schema.withConstructorDefault(Effect.succeed(""))
    ),
  },
  {
    access: workspaceMembersWith("manageBilling"),
    rejects: [ProjectNotFoundError, WorkspaceMemberNotFoundError],
  }
);

export type CreateSpendCommand = typeof CreateSpendCommand.Type;

export const UpdateSpendCommand = WorkspaceCommand(
  "spend/UpdateSpend",
  {
    spendId: SpendId,
    patch: SpendPatch,
  },
  {
    access: workspaceMembersWith("manageBilling"),
    rejects: [
      SpendNotFoundError,
      ProjectNotFoundError,
      WorkspaceMemberNotFoundError,
    ],
  }
);

export type UpdateSpendCommand = typeof UpdateSpendCommand.Type;

export const DeleteSpendCommand = WorkspaceCommand(
  "spend/DeleteSpend",
  {
    spendId: SpendId,
  },
  {
    access: workspaceMembersWith("manageBilling"),
    rejects: [SpendNotFoundError],
  }
);

export type DeleteSpendCommand = typeof DeleteSpendCommand.Type;

export const spendSyncCommands = [
  CreateSpendCommand,
  UpdateSpendCommand,
  DeleteSpendCommand,
] as const;
