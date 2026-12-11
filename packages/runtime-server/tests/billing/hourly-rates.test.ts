import { describe, expect, it } from "@effect/vitest";
import { Database, hourlyRatesTable } from "@recount/db";
import {
  CurrencyCode,
  HourlyRateAmount,
  HourlyRateTarget,
  DeleteHourlyRateCommand,
  SetHourlyRateCommand,
  UpdateBillingSettingsCommand,
} from "@recount/domain/billing";
import type { HourlyRate } from "@recount/domain/billing";
import { DeleteClientCommand } from "@recount/domain/client";
import { DeleteProjectCommand } from "@recount/domain/project";
import { generateUuid, IdempotencyKey } from "@recount/kernel";
import * as CalendarDate from "@recount/kernel/calendar-date";
import { BigDecimal, Effect, Schema } from "effect";

import { BillingQueries } from "#capabilities/billing";
import { WorkspaceCommandDispatcher } from "#command";

import { seedClient } from "../../seed/client.ts";
import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMember } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asWorkspaceMember,
  dispatchAsWorkspaceMember,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const amount = (value: string) =>
  Schema.decodeSync(HourlyRateAmount)(BigDecimal.fromStringUnsafe(value));

describe("hourly rates", () => {
  it.effect("are set, replaced and removed per target", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const project = yield* seedProject({ workspace });
      const client = yield* seedClient({ workspace });

      const owner = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "owner",
      });

      const projectTarget = HourlyRateTarget.cases.Project.make({
        projectId: project.id,
      });

      const clientTarget = HourlyRateTarget.cases.Client.make({
        clientId: client.id,
      });

      const setHourlyRate = (hourlyRate: HourlyRate) =>
        dispatchAsWorkspaceMember(owner)(
          SetHourlyRateCommand.make({ hourlyRate })
        );

      const deleteHourlyRate = (
        target: HourlyRateTarget,
        effectiveFrom: CalendarDate.CalendarDate | null = null
      ) =>
        dispatchAsWorkspaceMember(owner)(
          DeleteHourlyRateCommand.make({ target, effectiveFrom })
        );

      const getHourlyRates = Effect.gen(function* () {
        const billingQueries = yield* BillingQueries;

        return (yield* billingQueries.get).hourlyRates;
      }).pipe(asWorkspaceMember(owner));

      yield* setHourlyRate({
        target: clientTarget,
        effectiveFrom: null,
        amount: amount("95.10"),
      });
      yield* setHourlyRate({
        target: clientTarget,
        effectiveFrom: null,
        amount: amount("90"),
      });
      yield* setHourlyRate({
        target: projectTarget,
        effectiveFrom: null,
        amount: amount("100"),
      });
      yield* setHourlyRate({
        target: projectTarget,
        effectiveFrom: null,
        amount: amount("0.01"),
      });
      yield* setHourlyRate({
        target: clientTarget,
        effectiveFrom: CalendarDate.make("2026-03-01"),
        amount: amount("100"),
      });
      yield* setHourlyRate({
        target: clientTarget,
        effectiveFrom: CalendarDate.make("2026-04-01"),
        amount: amount("110"),
      });
      yield* setHourlyRate({
        target: clientTarget,
        effectiveFrom: CalendarDate.make("2026-05-01"),
        amount: null,
      });

      const replaced = yield* getHourlyRates;

      yield* deleteHourlyRate(clientTarget);

      expect(replaced).toHaveLength(5);
      expect(replaced).toContainEqual({
        target: clientTarget,
        effectiveFrom: null,
        amount: amount("90"),
      });
      expect(replaced).toContainEqual({
        target: projectTarget,
        effectiveFrom: null,
        amount: amount("0.01"),
      });
      expect(replaced).toContainEqual({
        target: clientTarget,
        effectiveFrom: "2026-03-01",
        amount: amount("100"),
      });
      expect(replaced).toContainEqual({
        target: clientTarget,
        effectiveFrom: "2026-04-01",
        amount: amount("110"),
      });
      expect(replaced).toContainEqual({
        target: clientTarget,
        effectiveFrom: "2026-05-01",
        amount: null,
      });
      const hourlyRates = yield* getHourlyRates;
      expect(hourlyRates).toHaveLength(4);
      expect(hourlyRates).not.toContainEqual({
        target: clientTarget,
        effectiveFrom: null,
        amount: amount("90"),
      });
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("deletes one dated entry and keeps sibling dates", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const client = yield* seedClient({ workspace });

      const clientTarget = HourlyRateTarget.cases.Client.make({
        clientId: client.id,
      });

      const owner = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "owner",
      });

      const dispatch = dispatchAsWorkspaceMember(owner);

      yield* dispatch(
        SetHourlyRateCommand.make({
          hourlyRate: {
            target: clientTarget,
            effectiveFrom: null,
            amount: amount("90"),
          },
        })
      );
      yield* dispatch(
        SetHourlyRateCommand.make({
          hourlyRate: {
            target: clientTarget,
            effectiveFrom: CalendarDate.make("2026-03-01"),
            amount: amount("100"),
          },
        })
      );
      yield* dispatch(
        SetHourlyRateCommand.make({
          hourlyRate: {
            target: clientTarget,
            effectiveFrom: CalendarDate.make("2026-04-01"),
            amount: amount("110"),
          },
        })
      );
      yield* dispatch(
        DeleteHourlyRateCommand.make({
          target: clientTarget,
          effectiveFrom: CalendarDate.make("2026-03-01"),
        })
      );

      const billingQueries = yield* BillingQueries.pipe(
        asWorkspaceMember(owner)
      );

      const { hourlyRates } = yield* billingQueries.get;
      expect(hourlyRates).toHaveLength(2);
      expect(hourlyRates).toContainEqual({
        target: clientTarget,
        effectiveFrom: null,
        amount: amount("90"),
      });
      expect(hourlyRates).toContainEqual({
        target: clientTarget,
        effectiveFrom: "2026-04-01",
        amount: amount("110"),
      });
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("moves a rate to another date atomically in one sync push", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const client = yield* seedClient({ workspace });

      const clientTarget = HourlyRateTarget.cases.Client.make({
        clientId: client.id,
      });

      const owner = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "owner",
      });

      const dispatch = dispatchAsWorkspaceMember(owner);

      yield* dispatch(
        SetHourlyRateCommand.make({
          hourlyRate: {
            target: clientTarget,
            effectiveFrom: CalendarDate.make("2026-03-01"),
            amount: amount("100"),
          },
        })
      );

      yield* Effect.gen(function* () {
        const workspaceCommandDispatcher = yield* WorkspaceCommandDispatcher;

        return yield* workspaceCommandDispatcher.dispatchSyncGroup({
          idempotencyKey: IdempotencyKey.make(generateUuid()),
          commands: [
            DeleteHourlyRateCommand.make({
              target: clientTarget,
              effectiveFrom: CalendarDate.make("2026-03-01"),
            }),
            SetHourlyRateCommand.make({
              hourlyRate: {
                target: clientTarget,
                effectiveFrom: CalendarDate.make("2026-04-01"),
                amount: amount("105"),
              },
            }),
          ],
        });
      }).pipe(asWorkspaceMember(owner));

      const billingQueries = yield* BillingQueries.pipe(
        asWorkspaceMember(owner)
      );

      const { hourlyRates } = yield* billingQueries.get;
      expect(hourlyRates).toStrictEqual([
        {
          target: clientTarget,
          effectiveFrom: "2026-04-01",
          amount: amount("105"),
        },
      ]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("requires billing write permission to delete a rate", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const client = yield* seedClient({ workspace });

      const workspaceMember = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "member",
      });

      const error = yield* dispatchAsWorkspaceMember(workspaceMember)(
        DeleteHourlyRateCommand.make({
          target: HourlyRateTarget.cases.Client.make({ clientId: client.id }),
          effectiveFrom: null,
        })
      ).pipe(Effect.flip);

      expect(error._tag).toBe("authorization/AuthorizationError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("cannot target a Project of another Workspace", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const otherProject = yield* seedProject({
        workspace: yield* seedWorkspace(),
      });

      const owner = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "owner",
      });

      const error = yield* dispatchAsWorkspaceMember(owner)(
        SetHourlyRateCommand.make({
          hourlyRate: {
            target: HourlyRateTarget.cases.Project.make({
              projectId: otherProject.id,
            }),
            effectiveFrom: null,
            amount: amount("50"),
          },
        })
      ).pipe(Effect.flip);

      expect(error._tag).toBe("project/ProjectNotFoundError");

      const deleteError = yield* dispatchAsWorkspaceMember(owner)(
        DeleteHourlyRateCommand.make({
          target: HourlyRateTarget.cases.Project.make({
            projectId: otherProject.id,
          }),
          effectiveFrom: null,
        })
      ).pipe(Effect.flip);

      expect(deleteError._tag).toBe("project/ProjectNotFoundError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("cannot target a Client of another Workspace", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const otherClient = yield* seedClient({
        workspace: yield* seedWorkspace(),
      });

      const owner = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "owner",
      });

      const error = yield* dispatchAsWorkspaceMember(owner)(
        SetHourlyRateCommand.make({
          hourlyRate: {
            target: HourlyRateTarget.cases.Client.make({
              clientId: otherClient.id,
            }),
            effectiveFrom: null,
            amount: amount("50"),
          },
        })
      ).pipe(Effect.flip);

      expect(error._tag).toBe("client/ClientNotFoundError");

      const deleteError = yield* dispatchAsWorkspaceMember(owner)(
        DeleteHourlyRateCommand.make({
          target: HourlyRateTarget.cases.Client.make({
            clientId: otherClient.id,
          }),
          effectiveFrom: null,
        })
      ).pipe(Effect.flip);

      expect(deleteError._tag).toBe("client/ClientNotFoundError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("go away with their Client", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const workspace = yield* seedWorkspace();
      const client = yield* seedClient({ workspace });

      const owner = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "owner",
      });

      const dispatch = dispatchAsWorkspaceMember(owner);

      yield* dispatch(
        SetHourlyRateCommand.make({
          hourlyRate: {
            target: HourlyRateTarget.cases.Client.make({ clientId: client.id }),
            effectiveFrom: null,
            amount: amount("50"),
          },
        })
      );
      yield* dispatch(DeleteClientCommand.make({ clientId: client.id }));

      const rows = yield* database.drizzle
        .select()
        .from(hourlyRatesTable)
        .execute();

      expect(rows).toStrictEqual([]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("go away with their Project", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const workspace = yield* seedWorkspace();
      const project = yield* seedProject({ workspace });

      const owner = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "owner",
      });

      const dispatch = dispatchAsWorkspaceMember(owner);

      yield* dispatch(
        SetHourlyRateCommand.make({
          hourlyRate: {
            target: HourlyRateTarget.cases.Project.make({
              projectId: project.id,
            }),
            effectiveFrom: null,
            amount: amount("50"),
          },
        })
      );
      yield* dispatch(DeleteProjectCommand.make({ projectId: project.id }));

      const rows = yield* database.drizzle
        .select()
        .from(hourlyRatesTable)
        .execute();

      expect(rows).toStrictEqual([]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

describe("billing reads", () => {
  it.effect("see only their own Workspace", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();
      const otherWorkspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "owner",
      });

      const otherOwner = yield* seedUserWithWorkspaceMember({
        workspace: otherWorkspace,
        role: "owner",
      });

      const otherClient = yield* seedClient({ workspace: otherWorkspace });

      yield* dispatchAsWorkspaceMember(otherOwner)(
        SetHourlyRateCommand.make({
          hourlyRate: {
            target: HourlyRateTarget.cases.Client.make({
              clientId: otherClient.id,
            }),
            effectiveFrom: null,
            amount: amount("90"),
          },
        })
      );
      yield* dispatchAsWorkspaceMember(otherOwner)(
        UpdateBillingSettingsCommand.make({
          patch: { currency: CurrencyCode.make("USD") },
        })
      );

      const billing = yield* Effect.gen(function* () {
        const billingQueries = yield* BillingQueries;

        return yield* billingQueries.get;
      }).pipe(asWorkspaceMember(owner));

      expect(billing).toStrictEqual({
        settings: { currency: "EUR" },
        hourlyRates: [],
      });
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});

describe("billing settings", () => {
  it.effect("start in euros and change currency", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "owner",
      });

      const getCurrency = Effect.gen(function* () {
        const billingQueries = yield* BillingQueries;

        return (yield* billingQueries.get).settings.currency;
      }).pipe(asWorkspaceMember(owner));

      const initial = yield* getCurrency;

      yield* dispatchAsWorkspaceMember(owner)(
        UpdateBillingSettingsCommand.make({
          patch: { currency: CurrencyCode.make("USD") },
        })
      );

      expect(initial).toBe("EUR");
      const currency = yield* getCurrency;
      expect(currency).toBe("USD");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("are hidden from Members", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const workspaceMember = yield* seedUserWithWorkspaceMember({
        workspace,
        role: "member",
      });

      const error = yield* BillingQueries.pipe(
        Effect.flatMap((billingQueries) => billingQueries.get),
        asWorkspaceMember(workspaceMember),
        Effect.flip
      );

      expect(error._tag).toBe("authorization/AuthorizationError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
