import { describe, expect, it } from "@effect/vitest";
import { generateUuid, ProjectId, WorkspaceMemberId } from "@recount/kernel";
import { Array, BigDecimal, DateTime, Duration, Option } from "effect";

import { CurrencyCode } from "#billing";
import { allocateSpends, SpendTarget } from "#spend";
import type { Spend, SpendAllocation } from "#spend";
import type { TimeEntry } from "#time-entry";

import { makeSpendFixture } from "../../fixtures/spend.ts";
import { makeTimeEntryFixture } from "../../fixtures/time-entry.ts";

const euro = CurrencyCode.make("EUR");

const workspaceMemberId = WorkspaceMemberId.make(generateUuid());

const workspaceMemberTarget = SpendTarget.cases.WorkspaceMember.make({
  workspaceMemberId,
});

const timeEntry = (
  projectId: ProjectId | null,
  duration: Duration.Duration,
  startedAt = DateTime.makeUnsafe("2026-11-16T09:00:00Z")
) =>
  makeTimeEntryFixture({
    workspaceMemberId,
    projectId,
    interval: {
      start: startedAt,
      end: DateTime.addDuration(startedAt, duration),
    },
  });

// In id order, because the shares are allocated in id order.
const firstProjectId = ProjectId.make("00000000-0000-7000-8000-000000000001");
const secondProjectId = ProjectId.make("00000000-0000-7000-8000-000000000002");
const thirdProjectId = ProjectId.make("00000000-0000-7000-8000-000000000003");

const allocateSpend = (
  oneSpend: Spend,
  timeEntries: ReadonlyArray<TimeEntry>,
  currency: CurrencyCode,
  timeZone: DateTime.TimeZone = DateTime.zoneMakeNamedUnsafe("UTC")
) =>
  Option.getOrThrow(
    Array.head(
      allocateSpends({ spends: [oneSpend], timeEntries, currency, timeZone })
    )
  );

const formatShares = (allocation: SpendAllocation) =>
  allocation.shares.map((share) => [
    share.projectId,
    BigDecimal.format(share.amount),
  ]);

describe(allocateSpends, () => {
  it("gives a Project's Spend to that Project, exactly", () => {
    const allocation = allocateSpend(
      makeSpendFixture({
        target: SpendTarget.cases.Project.make({ projectId: firstProjectId }),
        amount: "120",
      }),
      [timeEntry(secondProjectId, Duration.hours(3))],
      euro
    );

    expect(formatShares(allocation)).toStrictEqual([[firstProjectId, "120"]]);
  });

  it("splits a Workspace Member's Spend by their Project time, rounded so the shares add up to it", () => {
    const allocation = allocateSpend(
      makeSpendFixture({ target: workspaceMemberTarget, amount: "100" }),
      [
        timeEntry(firstProjectId, Duration.hours(1)),
        timeEntry(secondProjectId, Duration.hours(1)),
        timeEntry(thirdProjectId, Duration.hours(4)),
      ],
      euro
    );

    // Rounded alone, the shares are 16.67 + 16.67 + 66.67 = 100.01.
    expect(formatShares(allocation)).toStrictEqual([
      [firstProjectId, "16.66"],
      [secondProjectId, "16.67"],
      [thirdProjectId, "66.67"],
    ]);
    expect(
      BigDecimal.format(
        BigDecimal.sumAll(allocation.shares.map((share) => share.amount))
      )
    ).toBe("100");
  });

  it("gives the spare unit to the same Project in any order of the time", () => {
    const time = [
      timeEntry(firstProjectId, Duration.hours(1)),
      timeEntry(secondProjectId, Duration.hours(1)),
      timeEntry(thirdProjectId, Duration.hours(1)),
    ];

    const shareOfThird = (timeEntries: typeof time) =>
      formatShares(
        allocateSpend(
          makeSpendFixture({ target: workspaceMemberTarget, amount: "100" }),
          timeEntries,
          euro
        )
      ).find(([projectId]) => projectId === thirdProjectId);

    expect(shareOfThird(time)).toStrictEqual([thirdProjectId, "33.34"]);
    expect(shareOfThird(time.toReversed())).toStrictEqual([
      thirdProjectId,
      "33.34",
    ]);
  });

  it("leaves out Projects whose share rounds to nothing", () => {
    const projectIds = Array.makeBy(10, () => ProjectId.make(generateUuid()));

    const allocation = allocateSpend(
      makeSpendFixture({ target: workspaceMemberTarget, amount: "0.05" }),
      projectIds.map((projectId) => timeEntry(projectId, Duration.hours(1))),
      euro
    );

    expect(
      allocation.shares.map((share) => BigDecimal.format(share.amount))
    ).toStrictEqual(["0.01", "0.01", "0.01", "0.01", "0.01"]);
  });

  it("gives nothing to a Project with only zero-length time", () => {
    const allocation = allocateSpend(
      makeSpendFixture({ target: workspaceMemberTarget, amount: "100.50" }),
      [
        timeEntry(firstProjectId, Duration.hours(1)),
        timeEntry(thirdProjectId, Duration.zero),
      ],
      CurrencyCode.make("JPY")
    );

    expect(formatShares(allocation)).toStrictEqual([[firstProjectId, "100.5"]]);
  });

  it("gives no share for time without a Project", () => {
    const allocation = allocateSpend(
      makeSpendFixture({ target: workspaceMemberTarget, amount: "60" }),
      [
        timeEntry(firstProjectId, Duration.hours(1)),
        timeEntry(null, Duration.hours(2)),
      ],
      euro
    );

    expect(formatShares(allocation)).toStrictEqual([[firstProjectId, "60"]]);
  });

  it("leaves the Spend unassigned when the Workspace Member has no Project time in its period", () => {
    const workspaceMemberSpend = makeSpendFixture({
      target: workspaceMemberTarget,
      amount: "40",
    });

    const allocation = allocateSpend(
      workspaceMemberSpend,
      [
        timeEntry(
          firstProjectId,
          Duration.hours(1),
          DateTime.makeUnsafe("2026-12-01T00:00:00Z")
        ),
        {
          ...timeEntry(secondProjectId, Duration.hours(1)),
          workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
        },
      ],
      euro
    );

    expect(allocation.shares).toStrictEqual([]);
  });

  it("draws a Spend's days in the Workspace time zone, not in UTC", () => {
    // November in Amsterdam runs from 31 October 23:00 to 30 November 23:00 UTC.
    const allocation = allocateSpend(
      makeSpendFixture({ target: workspaceMemberTarget, amount: "30" }),
      [
        timeEntry(
          firstProjectId,
          Duration.hours(1),
          DateTime.makeUnsafe("2026-10-31T23:30:00Z")
        ),
        timeEntry(
          secondProjectId,
          Duration.hours(1),
          DateTime.makeUnsafe("2026-11-30T23:30:00Z")
        ),
      ],
      euro,
      DateTime.zoneMakeNamedUnsafe("Europe/Amsterdam")
    );

    expect(formatShares(allocation)).toStrictEqual([[firstProjectId, "30"]]);
  });
});
