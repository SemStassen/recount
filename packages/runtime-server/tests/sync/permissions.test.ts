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
  HourlyRateTarget,
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
} from "@recount/domain/billing";
import { SetProjectBudgetCommand } from "@recount/domain/budget";
import {
  ArchiveClientCommand,
  ClientName,
  CreateClientCommand,
  DeleteClientCommand,
  UnarchiveClientCommand,
  UpdateClientCommand,
} from "@recount/domain/client";
import {
  LinkClientCommand,
  LinkProjectCommand,
} from "@recount/domain/connector";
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
  SpendAmountFromString,
  SpendTarget,
  SpendVendor,
  UpdateSpendCommand,
} from "@recount/domain/spend";
import { SyncCommand } from "@recount/domain/sync";
import { UpdateWorkspaceCommand } from "@recount/domain/workspace";
import {
  ActivityId,
  AuthorizationError,
  CalendarDate,
  ClientId,
  ExternalClientId,
  ExternalProjectId,
  ExternalScopeId,
  generateUuid,
  ProjectId,
  SpendId,
} from "@recount/kernel";
import { Effect, Schema } from "effect";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { dispatchAs, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

const activityId = ActivityId.make(generateUuid());
const clientId = ClientId.make(generateUuid());
const projectId = ProjectId.make(generateUuid());
const spendId = SpendId.make(generateUuid());
const externalScopeId = ExternalScopeId.make("scope-1");

// One Command for each Sync Command that needs a permission. Members have none of them.
const commandsMembersCannotPush = [
  CreateActivityCommand.make({
    name: ActivityName.make("Design"),
  }),
  UpdateActivityCommand.make({ activityId, patch: {} }),
  ArchiveActivityCommand.make({ activityId }),
  UnarchiveActivityCommand.make({ activityId }),
  DeleteActivityCommand.make({ activityId }),
  SetHourlyRateCommand.make({
    target: HourlyRateTarget.cases.Workspace.make({}),
    amount: null,
  }),
  SetProjectBudgetCommand.make({ projectId, amount: null }),
  UpdateBillingSettingsCommand.make({ patch: {} }),
  CreateClientCommand.make({ name: ClientName.make("Acme") }),
  UpdateClientCommand.make({ clientId, patch: {} }),
  ArchiveClientCommand.make({ clientId }),
  UnarchiveClientCommand.make({ clientId }),
  DeleteClientCommand.make({ clientId }),
  LinkClientCommand.make({
    provider: "float",
    externalScopeId,
    clientId,
    externalClientId: ExternalClientId.make("ext-client-1"),
  }),
  LinkProjectCommand.make({
    provider: "float",
    externalScopeId,
    projectId,
    externalProjectId: ExternalProjectId.make("ext-project-1"),
  }),
  CreateProjectCommand.make({
    name: ProjectName.make("Website"),
  }),
  UpdateProjectCommand.make({ projectId, patch: {} }),
  ArchiveProjectCommand.make({ projectId }),
  UnarchiveProjectCommand.make({ projectId }),
  DeleteProjectCommand.make({ projectId }),
  CreateSpendCommand.make({
    target: SpendTarget.cases.Project.make({ projectId }),
    period: {
      firstDay: CalendarDate.make("2026-10-01"),
      lastDay: CalendarDate.make("2026-10-31"),
    },
    amount: Schema.decodeSync(SpendAmountFromString)("40"),
    vendor: SpendVendor.make("Anthropic"),
  }),
  UpdateSpendCommand.make({ spendId, patch: {} }),
  DeleteSpendCommand.make({ spendId }),
  UpdateWorkspaceCommand.make({ patch: {} }),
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
