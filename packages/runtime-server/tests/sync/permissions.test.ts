import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import {
  ActivityName,
  ArchiveActivityCommand,
  CreateActivityCommand,
  DeleteActivityCommand,
  UnarchiveActivityCommand,
  UpdateActivityCommand,
} from "@recount/domain/activity";
import {
  CostRateTarget,
  HourlyRateTarget,
  MoneyAmount,
  SetCostRateCommand,
  SetHourlyRateCommand,
  SetProjectBudgetCommand,
  UpdateBillingSettingsCommand,
} from "@recount/domain/billing";
import {
  ArchiveClientCommand,
  ClientName,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
  UpdateClientCommand,
} from "@recount/domain/client";
import {
  ArchiveProjectCommand,
  CreateProjectCommand,
  DeleteProjectCommand,
  ProjectName,
  UnarchiveProjectCommand,
  UpdateProjectCommand,
} from "@recount/domain/project";
import {
  CreateSpendCommand,
  DeleteSpendCommand,
  SpendTarget,
  SpendVendor,
  UpdateSpendCommand,
} from "@recount/domain/spend";
import { SyncCommand } from "@recount/domain/sync";
import { UpdateWorkspaceCommand } from "@recount/domain/workspace";
import {
  ActivityId,
  AuthorizationError,
  ClientId,
  generateUuid,
  ProjectId,
  SpendId,
} from "@recount/kernel";
import { BigDecimal, DateTime, Effect } from "effect";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { dispatchAs, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const activityId = ActivityId.make(generateUuid());
const clientId = ClientId.make(generateUuid());
const projectId = ProjectId.make(generateUuid());
const spendId = SpendId.make(generateUuid());

// One Command for each Sync Command that needs a permission. Members have none of them.
const commandsMembersCannotPush = [
  CreateActivityCommand.make({
    input: { name: ActivityName.make("Design") },
  }),
  UpdateActivityCommand.make({ input: { id: activityId, patch: {} } }),
  ArchiveActivityCommand.make({ input: { id: activityId } }),
  UnarchiveActivityCommand.make({ input: { id: activityId } }),
  DeleteActivityCommand.make({ input: { id: activityId } }),
  SetHourlyRateCommand.make({
    input: { target: HourlyRateTarget.cases.Workspace.make({}), amount: null },
  }),
  SetCostRateCommand.make({
    input: { target: CostRateTarget.cases.Workspace.make({}), amount: null },
  }),
  SetProjectBudgetCommand.make({ input: { projectId, amount: null } }),
  UpdateBillingSettingsCommand.make({ input: { patch: {} } }),
  CreateClientCommand.make({ input: { name: ClientName.make("Acme") } }),
  UpdateClientCommand.make({ input: { id: clientId, patch: {} } }),
  ArchiveClientCommand.make({ input: { id: clientId } }),
  UnarchiveClientCommand.make({ input: { id: clientId } }),
  DeleteClientCommand.make({ input: { id: clientId } }),
  CreateProjectCommand.make({
    input: { name: ProjectName.make("Website") },
  }),
  UpdateProjectCommand.make({ input: { id: projectId, patch: {} } }),
  ArchiveProjectCommand.make({ input: { id: projectId } }),
  UnarchiveProjectCommand.make({ input: { id: projectId } }),
  DeleteProjectCommand.make({ input: { id: projectId } }),
  CreateSpendCommand.make({
    input: {
      target: SpendTarget.cases.Project.make({ projectId }),
      period: {
        start: DateTime.makeUnsafe("2026-10-01T00:00:00Z"),
        end: DateTime.makeUnsafe("2026-11-01T00:00:00Z"),
      },
      amount: MoneyAmount.make(BigDecimal.fromBigInt(40n)),
      vendor: SpendVendor.make("Anthropic"),
    },
  }),
  UpdateSpendCommand.make({ input: { id: spendId, patch: {} } }),
  DeleteSpendCommand.make({ input: { id: spendId } }),
  UpdateWorkspaceCommand.make({ input: { patch: {} } }),
];

describe("Sync Command permissions", () => {
  it("covers every Sync Command that needs a permission", () => {
    expect(
      commandsMembersCannotPush.map((command) => command._tag).toSorted()
    ).toStrictEqual(
      SyncCommand.members
        .filter((command) => command.access.permissions.length > 0)
        .map((command) => command.fields._tag.schema.literal)
        .toSorted()
    );
  });

  it.effect.each(commandsMembersCannotPush)(
    "refuses $_tag from a Member without logging it",
    (command) =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const error = yield* dispatchAs(member)(command).pipe(Effect.flip);

        const logged = yield* database.drizzle
          .select()
          .from(commandLogTable)
          .execute();

        expect(error).toStrictEqual(
          new AuthorizationError({
            permission: SyncCommand.cases[command._tag].access.permissions[0],
          })
        );
        expect(logged).toStrictEqual([]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
