import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database } from "@recount/db";
import {
  ArchiveClientCommand,
  CreateClientCommand,
  ClientName,
} from "@recount/domain/client";
import { ConnectIntegrationCommand } from "@recount/domain/integration";
import {
  DeleteProjectCommand,
  ProjectNotFoundError,
} from "@recount/domain/project";
import { WorkspaceCommandEnvelope } from "@recount/domain/sync";
import { ChangeWorkspaceMemberRoleCommand } from "@recount/domain/workspace-member";
import { AuthorizationError, generateUuid, ProjectId } from "@recount/kernel";
import { DateTime, Effect, Exit, Layer, Redacted } from "effect";

import { ClientQueries } from "#capabilities/client";
import { LinearApiClient } from "#capabilities/connector/adapters";
import { Encryption } from "#encryption";
import { CommandDispatcher } from "#sync";

import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asWorkspaceMember,
  deliverAs,
  dispatchAs,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const loggedCommands = Effect.fnUntraced(function* () {
  const database = yield* Database;

  return yield* database.drizzle.select().from(commandLogTable).execute();
});

describe(CommandDispatcher, () => {
  it.effect("applies a Command once and logs it for the acting member", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const command = CreateClientCommand.make({
        name: ClientName.make("Acme"),
      });

      const envelope = WorkspaceCommandEnvelope.make({ command });

      const [first, retry] = yield* Effect.all([
        deliverAs(owner)(envelope),
        deliverAs(owner)(envelope),
      ]);

      expect(first).toBeNull();
      expect(retry).toBeNull();

      const logged = yield* loggedCommands();

      expect(logged).toHaveLength(1);
      expect(logged[0]).toMatchObject({
        workspaceId: workspace.id,
        workspaceMemberId: owner.activeWorkspaceMember.id,
        commandId: envelope.commandId,
        tag: "client/CreateClient",
        command: { clientId: command.clientId, name: "Acme" },
      });
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("keeps the Command ids of each Workspace apart", () =>
    Effect.gen(function* () {
      const [first, second] = yield* Effect.all([
        seedWorkspace(),
        seedWorkspace(),
      ]);

      const [firstOwner, secondOwner] = yield* Effect.all([
        seedUserWithWorkspaceMembership({ workspace: first, role: "owner" }),
        seedUserWithWorkspaceMembership({ workspace: second, role: "owner" }),
      ]);

      const envelope = WorkspaceCommandEnvelope.make({
        command: CreateClientCommand.make({ name: ClientName.make("Acme") }),
      });

      // A client of the second Workspace sends a Command id that the first Workspace holds.
      const reused = WorkspaceCommandEnvelope.make({
        commandId: envelope.commandId,
        command: CreateClientCommand.make({ name: ClientName.make("Globex") }),
      });

      yield* deliverAs(firstOwner)(envelope);

      yield* deliverAs(secondOwner)(reused);

      const logged = yield* loggedCommands();

      expect(logged.map(({ workspaceId }) => workspaceId)).toStrictEqual([
        first.id,
        second.id,
      ]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "logs nothing for a Command refused for its access or by its rule",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const member = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        const refusedAccess = yield* dispatchAs(member)(
          ChangeWorkspaceMemberRoleCommand.make({
            workspaceMemberId: member.activeWorkspaceMember.id,
            role: "admin",
          })
        ).pipe(Effect.flip);

        const refusedByRule = yield* dispatchAs(owner)(
          DeleteProjectCommand.make({
            projectId: ProjectId.make(generateUuid()),
          })
        ).pipe(Effect.flip);

        expect(refusedAccess).toBeInstanceOf(AuthorizationError);
        expect(refusedByRule).toBeInstanceOf(ProjectNotFoundError);
        const logged = yield* loggedCommands();
        expect(logged).toStrictEqual([]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "treats a Command id reused for another Command or by another Member as a defect and applies nothing",
    () =>
      Effect.gen(function* () {
        const workspace = yield* seedWorkspace();

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const admin = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "admin",
        });

        const create = CreateClientCommand.make({
          name: ClientName.make("Acme"),
        });

        const envelope = WorkspaceCommandEnvelope.make({ command: create });

        yield* deliverAs(owner)(envelope);

        const anotherCommand = yield* deliverAs(owner)(
          WorkspaceCommandEnvelope.make({
            commandId: envelope.commandId,
            command: ArchiveClientCommand.make({
              clientId: create.clientId,
              archivedAt: yield* DateTime.now,
            }),
          })
        ).pipe(Effect.exit);

        const anotherMember = yield* deliverAs(admin)(envelope).pipe(
          Effect.exit
        );

        expect(Exit.hasDies(anotherCommand)).toBe(true);
        expect(Exit.hasDies(anotherMember)).toBe(true);

        const clients = yield* ClientQueries.pipe(
          Effect.flatMap((clientQueries) => clientQueries.list),
          asWorkspaceMember(owner)
        );

        expect(clients.map(({ archivedAt }) => archivedAt)).toStrictEqual([
          null,
        ]);
        expect(yield* loggedCommands()).toHaveLength(1);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("logs a secret as redacted and keeps the Command's shape", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      yield* dispatchAs(owner)(
        ConnectIntegrationCommand.make({
          credentials: {
            provider: "linear",
            secrets: { apiKey: Redacted.make("linear-secret-key") },
          },
        })
      );

      const [logged] = yield* loggedCommands();

      expect(JSON.stringify(logged?.command)).not.toContain(
        "linear-secret-key"
      );
      expect(logged?.command).toMatchObject({
        credentials: {
          provider: "linear",
          secrets: { apiKey: "<redacted>" },
        },
      });
    }).pipe(
      Effect.provide([
        pgliteRuntimeTestLayer,
        Encryption.layer({
          key: Redacted.make("AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="),
        }),
        Layer.succeed(
          LinearApiClient,
          LinearApiClient.of(() => ({
            getOrganization: Effect.succeed({ id: "linear-org-1" }),
            listActiveProjects: Effect.succeed([]),
          }))
        ),
      ])
    )
  );
});
