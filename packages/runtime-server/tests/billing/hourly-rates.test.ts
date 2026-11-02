import { describe, expect, it } from "@effect/vitest";
import { Database, hourlyRatesTable } from "@recount/db";
import {
  CurrencyCode,
  HourlyRateAmount,
  HourlyRateTarget,
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
} from "@recount/domain/billing";
import { DeleteClientCommand } from "@recount/domain/client";
import { DeleteProjectCommand } from "@recount/domain/project";
import { Workspace } from "@recount/domain/workspace";
import { generateUuid, Slug, WorkspaceId } from "@recount/kernel";
import { BigDecimal, Effect, Schema } from "effect";

import { BillingQueries } from "#capabilities/billing";
import { WorkspaceCreationOperations } from "#capabilities/workspace";

import { seedClient } from "../../seed/client.ts";
import { seedProject } from "../../seed/project.ts";
import { seedUser } from "../../seed/user.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asMember,
  asUser,
  dispatchAs,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const amount = (value: string) =>
  Schema.decodeSync(HourlyRateAmount)(BigDecimal.fromStringUnsafe(value));

const workspaceTarget = HourlyRateTarget.cases.Workspace.make({});

describe("hourly rates", () => {
  it.effect("are set, replaced and removed per target", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const project = yield* seedProject({ workspace });
      const client = yield* seedClient({ workspace });

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const projectTarget = HourlyRateTarget.cases.Project.make({
        projectId: project.id,
      });

      const clientTarget = HourlyRateTarget.cases.Client.make({
        clientId: client.id,
      });

      const setHourlyRate = (target: HourlyRateTarget, value: string | null) =>
        dispatchAs(owner)(
          SetHourlyRateCommand.make({
            input: { target, amount: value === null ? null : amount(value) },
          })
        );

      const getHourlyRates = Effect.gen(function* () {
        const billingQueries = yield* BillingQueries;

        return (yield* billingQueries.get).hourlyRates;
      }).pipe(asMember(owner));

      yield* setHourlyRate(workspaceTarget, "95.10");
      yield* setHourlyRate(workspaceTarget, "90.00");
      yield* setHourlyRate(clientTarget, "80");
      yield* setHourlyRate(projectTarget, "100");
      yield* setHourlyRate(projectTarget, "0.01");
      yield* setHourlyRate(clientTarget, null);

      // PostgreSQL returns every amount with two decimals.
      const replaced = yield* getHourlyRates;

      yield* setHourlyRate(workspaceTarget, null);

      expect(replaced).toHaveLength(2);
      expect(replaced).toContainEqual({
        target: workspaceTarget,
        amount: amount("90.00"),
      });
      expect(replaced).toContainEqual({
        target: projectTarget,
        amount: amount("0.01"),
      });
      expect(yield* getHourlyRates).toStrictEqual([
        { target: projectTarget, amount: amount("0.01") },
      ]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("cannot target a Project of another Workspace", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const otherProject = yield* seedProject({
        workspace: yield* seedWorkspace(),
      });

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const error = yield* dispatchAs(owner)(
        SetHourlyRateCommand.make({
          input: {
            target: HourlyRateTarget.cases.Project.make({
              projectId: otherProject.id,
            }),
            amount: amount("50"),
          },
        })
      ).pipe(Effect.flip);

      expect(error._tag).toBe("project/ProjectNotFoundError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("cannot target a Client of another Workspace", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const otherClient = yield* seedClient({
        workspace: yield* seedWorkspace(),
      });

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const error = yield* dispatchAs(owner)(
        SetHourlyRateCommand.make({
          input: {
            target: HourlyRateTarget.cases.Client.make({
              clientId: otherClient.id,
            }),
            amount: amount("50"),
          },
        })
      ).pipe(Effect.flip);

      expect(error._tag).toBe("client/ClientNotFoundError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("go away with their Client", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const workspace = yield* seedWorkspace();
      const client = yield* seedClient({ workspace });

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const dispatch = dispatchAs(owner);

      yield* dispatch(
        SetHourlyRateCommand.make({
          input: {
            target: HourlyRateTarget.cases.Client.make({ clientId: client.id }),
            amount: amount("50"),
          },
        })
      );
      yield* dispatch(DeleteClientCommand.make({ input: { id: client.id } }));

      expect(
        yield* database.drizzle.select().from(hourlyRatesTable).execute()
      ).toStrictEqual([]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("go away with their Project", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const workspace = yield* seedWorkspace();
      const project = yield* seedProject({ workspace });

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const dispatch = dispatchAs(owner);

      yield* dispatch(
        SetHourlyRateCommand.make({
          input: {
            target: HourlyRateTarget.cases.Project.make({
              projectId: project.id,
            }),
            amount: amount("50"),
          },
        })
      );
      yield* dispatch(DeleteProjectCommand.make({ input: { id: project.id } }));

      expect(
        yield* database.drizzle.select().from(hourlyRatesTable).execute()
      ).toStrictEqual([]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

describe("billing settings", () => {
  it.effect("start in euros and change currency", () =>
    Effect.gen(function* () {
      const creator = yield* seedUser();

      const workspace = yield* WorkspaceCreationOperations.pipe(
        Effect.flatMap((workspaceCreationOperations) =>
          workspaceCreationOperations.create(
            Workspace.make({
              id: WorkspaceId.make(generateUuid()),
              name: "New workspace",
              slug: Slug.make(`new-${generateUuid()}`),
            })
          )
        ),
        asUser(creator)
      );

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const getBilling = BillingQueries.pipe(
        Effect.flatMap((billingQueries) => billingQueries.get),
        asMember(owner)
      );

      const created = yield* getBilling;

      yield* dispatchAs(owner)(
        UpdateBillingSettingsCommand.make({
          input: {
            patch: { currency: CurrencyCode.make("USD") },
          },
        })
      );

      const updated = yield* getBilling;

      expect(created.settings.currency).toBe("EUR");
      expect(updated.settings.currency).toBe("USD");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
