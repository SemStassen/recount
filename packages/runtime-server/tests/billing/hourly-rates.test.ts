import { describe, expect, it } from "@effect/vitest";
import { Database, projectsTable } from "@recount/db";
import { CurrencyCode, HourlyRate } from "@recount/domain/billing";
import { ClientName, ClientOperations } from "@recount/domain/client";
import { ProjectOperations } from "@recount/domain/project";
import { WorkspaceOperations } from "@recount/domain/workspace";
import { eq } from "drizzle-orm";
import { BigDecimal, Effect, Schema } from "effect";

import { seedClient } from "../../seed/client.ts";
import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { ClientQueries } from "../../src/capabilities/client/client-queries.ts";
import { ProjectQueries } from "../../src/capabilities/project/project-queries.ts";
import { WorkspaceQueries } from "../../src/capabilities/workspace/workspace-queries.ts";
import { asMember, runtimeTestLayer } from "../harness/runtime.ts";

const rate = (amount: string) =>
  Schema.decodeSync(HourlyRate)(BigDecimal.fromStringUnsafe(amount));

describe("hourly rates", () => {
  it.effect("store exactly on the Workspace, its Clients and Projects", () =>
    Effect.gen(function* () {
      const database = yield* Database;
      const workspace = yield* seedWorkspace();
      const client = yield* seedClient({ workspace });
      const project = yield* seedProject({ workspace, client });

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const stored = yield* Effect.gen(function* () {
        const workspaceOperations = yield* WorkspaceOperations;
        const clientOperations = yield* ClientOperations;
        const projectOperations = yield* ProjectOperations;
        const workspaceQueries = yield* WorkspaceQueries;
        const clientQueries = yield* ClientQueries;
        const projectQueries = yield* ProjectQueries;

        yield* workspaceOperations.update({
          patch: {
            currency: CurrencyCode.make("USD"),
            hourlyRate: rate("95.10"),
          },
        });
        yield* clientOperations.update({
          id: client.id,
          patch: { hourlyRate: rate("80") },
        });
        yield* projectOperations.update({
          id: project.id,
          patch: { hourlyRate: rate("0.01") },
        });

        return {
          workspace: (yield* workspaceQueries.listForUser(member.user.id)).find(
            (listed) => listed.id === workspace.id
          ),
          client: yield* clientQueries.getById(client.id),
          project: yield* projectQueries.getById(project.id),
        };
      }).pipe(asMember(member));

      // PostgreSQL returns every rate with two decimals.
      expect(stored.workspace?.currency).toBe("USD");
      expect(stored.workspace?.hourlyRate).toStrictEqual(rate("95.10"));
      expect(stored.client.hourlyRate).toStrictEqual(rate("80.00"));
      expect(stored.project.hourlyRate).toStrictEqual(rate("0.01"));

      const [row] = yield* database.drizzle
        .select({ hourlyRate: projectsTable.hourlyRate })
        .from(projectsTable)
        .where(eq(projectsTable.id, project.id))
        .execute();

      expect(row?.hourlyRate).toBe("0.01");
    }).pipe(Effect.provide(runtimeTestLayer))
  );

  it.effect("stay when an update changes other fields", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace({ hourlyRate: rate("95.00") });

      const client = yield* seedClient({
        workspace,
        hourlyRate: rate("80.00"),
      });

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const [updatedWorkspace, updatedClient] = yield* Effect.gen(function* () {
        const workspaceOperations = yield* WorkspaceOperations;
        const clientOperations = yield* ClientOperations;

        return [
          yield* workspaceOperations.update({
            patch: { currency: CurrencyCode.make("USD") },
          }),
          yield* clientOperations.update({
            id: client.id,
            patch: { name: ClientName.make("Renamed") },
          }),
        ] as const;
      }).pipe(asMember(member));

      expect(updatedWorkspace.hourlyRate).toStrictEqual(rate("95.00"));
      expect(updatedClient.hourlyRate).toStrictEqual(rate("80.00"));
    }).pipe(Effect.provide(runtimeTestLayer))
  );
});
