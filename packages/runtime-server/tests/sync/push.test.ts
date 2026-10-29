import { describe, expect, it } from "@effect/vitest";
import { commandLogTable, Database, projectsTable } from "@recount/db";
import {
  HourlyRateAmount,
  HourlyRateTarget,
  SetHourlyRateCommand,
} from "@recount/domain/billing";
import { CreateClientCommand, ClientName } from "@recount/domain/client";
import { SaveProjectSettingsCommand } from "@recount/domain/compositions";
import {
  DeleteProjectCommand,
  ProjectName,
  ProjectNotFoundError,
  UpdateProjectCommand,
} from "@recount/domain/project";
import { WorkspaceMemberNotFoundError } from "@recount/domain/workspace-member";
import { generateUuid, ProjectId } from "@recount/kernel";
import { eq } from "drizzle-orm";
import { BigDecimal, Effect, Schema } from "effect";

import { CommandDispatcher } from "#sync";

import { seedProject } from "../../seed/project.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import { asMember, pgliteRuntimeTestLayer } from "../harness/runtime.ts";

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
        input: {
          name: ClientName.make("Acme"),
        },
      });

      const [first, retry] = yield* Effect.gen(function* () {
        const commandDispatcher = yield* CommandDispatcher;

        return [
          yield* commandDispatcher.dispatch(command),
          yield* commandDispatcher.dispatch(command),
        ];
      }).pipe(asMember(owner));

      expect(first?.isDuplicate).toBe(false);
      expect(retry).toStrictEqual({ seq: first?.seq, isDuplicate: true });

      const logged = yield* loggedCommands();

      expect(logged).toHaveLength(1);
      expect(logged[0]).toMatchObject({
        seq: first?.seq,
        workspaceId: workspace.id,
        workspaceMemberId: owner.member.id,
        commandId: command.commandId,
        tag: "client/CreateClient",
        input: { id: command.input.id, name: "Acme" },
      });
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("logs nothing for a rejected Command", () =>
    Effect.gen(function* () {
      const workspace = yield* seedWorkspace();

      const owner = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "owner",
      });

      const error = yield* CommandDispatcher.pipe(
        Effect.flatMap((commandDispatcher) =>
          commandDispatcher.dispatch(
            DeleteProjectCommand.make({
              input: { id: ProjectId.make(generateUuid()) },
            })
          )
        ),
        Effect.flip,
        asMember(owner)
      );

      expect(error).toBeInstanceOf(ProjectNotFoundError);
      expect(yield* loggedCommands()).toStrictEqual([]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "rolls back every owner Command of a composition when one fails",
    () =>
      Effect.gen(function* () {
        const database = yield* Database;
        const workspace = yield* seedWorkspace();
        const project = yield* seedProject({ workspace, name: "Before" });

        const owner = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "owner",
        });

        const otherMember = yield* seedUserWithWorkspaceMembership({
          workspace: yield* seedWorkspace(),
          role: "owner",
        });

        const error = yield* CommandDispatcher.pipe(
          Effect.flatMap((commandDispatcher) =>
            commandDispatcher.dispatch(
              SaveProjectSettingsCommand.make({
                input: {
                  project: UpdateProjectCommand.make({
                    input: {
                      id: project.id,
                      patch: { name: ProjectName.make("After") },
                    },
                  }),
                  hourlyRate: SetHourlyRateCommand.make({
                    input: {
                      target: HourlyRateTarget.cases.WorkspaceMember.make({
                        workspaceMemberId: otherMember.member.id,
                      }),
                      amount: Schema.decodeSync(HourlyRateAmount)(
                        BigDecimal.fromStringUnsafe("100")
                      ),
                    },
                  }),
                },
              })
            )
          ),
          Effect.flip,
          asMember(owner)
        );

        expect(error).toBeInstanceOf(WorkspaceMemberNotFoundError);

        const [stored] = yield* database.drizzle
          .select({ name: projectsTable.name })
          .from(projectsTable)
          .where(eq(projectsTable.id, project.id))
          .execute();

        expect(stored?.name).toBe("Before");
        expect(yield* loggedCommands()).toStrictEqual([]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
