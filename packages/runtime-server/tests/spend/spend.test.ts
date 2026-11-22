import { describe, expect, it } from "@effect/vitest";
import {
  DeleteProjectCommand,
  ProjectInUseError,
} from "@recount/domain/project";
import {
  CreateSpendCommand,
  DeleteSpendCommand,
  SpendNotFoundError,
  SpendVendor,
  SpendAmountFromString,
  SpendTarget,
  UpdateSpendCommand,
} from "@recount/domain/spend";
import { CalendarDate } from "@recount/kernel";
import { Array, BigDecimal, DateTime, Effect, Schema } from "effect";

import { SpendQueries } from "#capabilities/spend";

import { seedProject } from "../../seed/project.ts";
import { seedTimeEntry } from "../../seed/time-entry.ts";
import { seedUserWithWorkspaceMembership } from "../../seed/workspace-member.ts";
import { seedWorkspace } from "../../seed/workspace.ts";
import {
  asWorkspaceMember,
  dispatchAs,
  pgliteRuntimeTestLayer,
} from "../harness/runtime.ts";

const amount = (value: string) =>
  Schema.decodeSync(SpendAmountFromString)(value);

const october = {
  firstDay: CalendarDate.make("2026-10-01"),
  lastDay: CalendarDate.make("2026-10-31"),
};

const listSpends = SpendQueries.pipe(
  Effect.flatMap((spendQueries) => spendQueries.list)
);

const setup = Effect.gen(function* () {
  const workspace = yield* seedWorkspace();
  const project = yield* seedProject({ workspace });

  const owner = yield* seedUserWithWorkspaceMembership({
    workspace,
    role: "owner",
  });

  return { workspace, project, owner };
});

describe("spend", () => {
  it.effect("is created, changed and deleted", () =>
    Effect.gen(function* () {
      const { project, owner } = yield* setup;
      const dispatch = dispatchAs(owner);
      const target = SpendTarget.cases.Project.make({ projectId: project.id });

      const create = CreateSpendCommand.make({
        input: {
          target,
          period: october,
          amount: amount("120"),
          vendor: SpendVendor.make("Review tool"),
          notes: "October invoice",
        },
      });

      const spendId = create.input.id;

      yield* dispatch(create);
      yield* dispatch(
        UpdateSpendCommand.make({
          input: {
            id: spendId,
            patch: { amount: amount("99.5") },
          },
        })
      );

      const updated = yield* listSpends.pipe(
        Effect.map(Array.map(({ spend }) => spend)),
        asWorkspaceMember(owner)
      );

      yield* dispatch(DeleteSpendCommand.make({ input: { id: spendId } }));

      const deleteAgain = yield* dispatch(
        DeleteSpendCommand.make({ input: { id: spendId } })
      ).pipe(Effect.flip);

      expect(updated).toStrictEqual([
        {
          id: spendId,
          target,
          period: october,
          amount: amount("99.5"),
          vendor: SpendVendor.make("Review tool"),
          notes: "October invoice",
        },
      ]);
      expect(deleteAgain).toStrictEqual(new SpendNotFoundError({ spendId }));
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("keeps a one-day period as given", () =>
    Effect.gen(function* () {
      const { project, owner } = yield* setup;

      const period = {
        firstDay: CalendarDate.make("2026-10-01"),
        lastDay: CalendarDate.make("2026-10-01"),
      };

      yield* dispatchAs(owner)(
        CreateSpendCommand.make({
          input: {
            target: SpendTarget.cases.Project.make({ projectId: project.id }),
            period,
            amount: amount("1"),
            vendor: SpendVendor.make("Review tool"),
          },
        })
      );

      const spends = yield* listSpends.pipe(asWorkspaceMember(owner));

      expect(spends.map(({ spend }) => spend.period)).toStrictEqual([period]);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect(
    "splits a Workspace Member's Spend by their Project time that starts in the period",
    () =>
      Effect.gen(function* () {
        const { workspace, project, owner } = yield* setup;
        const otherProject = yield* seedProject({ workspace });

        const spender = yield* seedUserWithWorkspaceMembership({
          workspace,
          role: "member",
        });

        yield* seedTimeEntry({
          member: spender,
          projectId: project.id,
          interval: {
            startedAt: DateTime.makeUnsafe("2026-10-31T23:00:00Z"),
            stoppedAt: DateTime.makeUnsafe("2026-11-01T02:00:00Z"),
          },
        });
        yield* seedTimeEntry({
          member: spender,
          projectId: otherProject.id,
          interval: {
            startedAt: DateTime.makeUnsafe("2026-11-01T09:00:00Z"),
            stoppedAt: DateTime.makeUnsafe("2026-11-01T17:00:00Z"),
          },
        });
        yield* seedTimeEntry({
          member: spender,
          interval: {
            startedAt: DateTime.makeUnsafe("2026-10-10T09:00:00Z"),
            stoppedAt: DateTime.makeUnsafe("2026-10-10T17:00:00Z"),
          },
        });
        yield* seedTimeEntry({
          member: owner,
          projectId: otherProject.id,
          interval: {
            startedAt: DateTime.makeUnsafe("2026-10-10T09:00:00Z"),
            stoppedAt: DateTime.makeUnsafe("2026-10-10T17:00:00Z"),
          },
        });

        yield* dispatchAs(owner)(
          CreateSpendCommand.make({
            input: {
              target: SpendTarget.cases.WorkspaceMember.make({
                workspaceMemberId: spender.activeWorkspaceMember.id,
              }),
              period: october,
              amount: amount("40"),
              vendor: SpendVendor.make("Agent seat"),
            },
          })
        );

        const [spendAllocation] = yield* listSpends.pipe(
          asWorkspaceMember(owner)
        );

        expect(
          spendAllocation?.shares.map((share) => ({
            ...share,
            amount: BigDecimal.format(share.amount),
          }))
        ).toStrictEqual([{ projectId: project.id, amount: "40" }]);
      }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect.each([
    ["Project", "project/ProjectNotFoundError"],
    ["WorkspaceMember", "workspace-member/WorkspaceMemberNotFoundError"],
  ] as const)("cannot target a %s of another Workspace", ([kind, expected]) =>
    Effect.gen(function* () {
      const { owner } = yield* setup;
      const otherWorkspace = yield* seedWorkspace();
      const otherProject = yield* seedProject({ workspace: otherWorkspace });

      const otherMember = yield* seedUserWithWorkspaceMembership({
        workspace: otherWorkspace,
        role: "member",
      });

      const target =
        kind === "Project"
          ? SpendTarget.cases.Project.make({ projectId: otherProject.id })
          : SpendTarget.cases.WorkspaceMember.make({
              workspaceMemberId: otherMember.activeWorkspaceMember.id,
            });

      const error = yield* dispatchAs(owner)(
        CreateSpendCommand.make({
          input: {
            target,
            period: october,
            amount: amount("40"),
            vendor: SpendVendor.make("Agent seat"),
          },
        })
      ).pipe(Effect.flip);

      expect(error._tag).toBe(expected);
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("cannot move to a Project of another Workspace", () =>
    Effect.gen(function* () {
      const { project, owner } = yield* setup;
      const dispatch = dispatchAs(owner);

      const otherProject = yield* seedProject({
        workspace: yield* seedWorkspace(),
      });

      const create = CreateSpendCommand.make({
        input: {
          target: SpendTarget.cases.Project.make({ projectId: project.id }),
          period: october,
          amount: amount("40"),
          vendor: SpendVendor.make("Review tool"),
        },
      });

      yield* dispatch(create);

      const error = yield* dispatch(
        UpdateSpendCommand.make({
          input: {
            id: create.input.id,
            patch: {
              target: SpendTarget.cases.Project.make({
                projectId: otherProject.id,
              }),
            },
          },
        })
      ).pipe(Effect.flip);

      expect(error._tag).toBe("project/ProjectNotFoundError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("keeps its Project from being deleted", () =>
    Effect.gen(function* () {
      const { project, owner } = yield* setup;
      const dispatch = dispatchAs(owner);

      yield* dispatch(
        CreateSpendCommand.make({
          input: {
            target: SpendTarget.cases.Project.make({ projectId: project.id }),
            period: october,
            amount: amount("120"),
            vendor: SpendVendor.make("Review tool"),
          },
        })
      );

      const error = yield* dispatch(
        DeleteProjectCommand.make({ input: { id: project.id } })
      ).pipe(Effect.flip);

      expect(error).toStrictEqual(
        new ProjectInUseError({ projectId: project.id })
      );
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );

  it.effect("is hidden from Members", () =>
    Effect.gen(function* () {
      const { workspace } = yield* setup;

      const member = yield* seedUserWithWorkspaceMembership({
        workspace,
        role: "member",
      });

      const error = yield* listSpends.pipe(
        asWorkspaceMember(member),
        Effect.flip
      );

      expect(error._tag).toBe("authorization/AuthorizationError");
    }).pipe(Effect.provide(pgliteRuntimeTestLayer))
  );
});
