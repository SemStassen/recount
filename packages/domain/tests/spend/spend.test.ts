import { describe, expect, it } from "@effect/vitest";
import { generateUuid, ProjectId, WorkspaceMemberId } from "@recount/kernel";
import { BigDecimal, DateTime, Duration, Schema } from "effect";

import { CurrencyCode, MoneyAmountFromString } from "#billing";
import { allocateSpend, SpendTarget } from "#spend";

const euro = CurrencyCode.make("EUR");

const amount = (value: string) =>
  Schema.decodeSync(MoneyAmountFromString)(value);

const workspaceMemberId = WorkspaceMemberId.make(generateUuid());

const memberTarget = SpendTarget.cases.WorkspaceMember.make({
  workspaceMemberId,
});

const period = {
  start: DateTime.makeUnsafe("2026-11-01T00:00:00Z"),
  end: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
};

const timeEntry = (
  projectId: ProjectId,
  duration: Duration.Duration,
  startedAt = DateTime.makeUnsafe("2026-11-16T09:00:00Z")
) => ({
  workspaceMemberId,
  projectId,
  startedAt,
  stoppedAt: DateTime.addDuration(startedAt, duration),
});

// In id order, because a tie between remainders goes to the lowest id.
const firstProjectId = ProjectId.make("00000000-0000-7000-8000-000000000001");
const secondProjectId = ProjectId.make("00000000-0000-7000-8000-000000000002");
const thirdProjectId = ProjectId.make("00000000-0000-7000-8000-000000000003");

const formatShares = (allocation: ReturnType<typeof allocateSpend>) =>
  allocation.shares.map((share) => [
    share.projectId,
    BigDecimal.format(share.amount),
    share.isEstimate,
  ]);

describe(allocateSpend, () => {
  it("gives a Project's Spend to that Project, exactly", () => {
    const allocation = allocateSpend(
      {
        target: SpendTarget.cases.Project.make({ projectId: firstProjectId }),
        amount: amount("120"),
        period,
      },
      [timeEntry(secondProjectId, Duration.hours(3))],
      euro
    );

    expect(formatShares(allocation)).toStrictEqual([
      [firstProjectId, "120", false],
    ]);
    expect(BigDecimal.isZero(allocation.unassigned)).toBe(true);
  });

  it("splits a Workspace Member's Spend by their Project time", () => {
    const allocation = allocateSpend(
      { target: memberTarget, period, amount: amount("100") },
      [
        timeEntry(firstProjectId, Duration.hours(6)),
        timeEntry(secondProjectId, Duration.hours(4)),
      ],
      euro
    );

    expect(formatShares(allocation)).toStrictEqual([
      [firstProjectId, "60", true],
      [secondProjectId, "40", true],
    ]);
  });

  it("rounds the shares so they add up to the Spend", () => {
    const allocation = allocateSpend(
      { target: memberTarget, period, amount: amount("100") },
      [
        timeEntry(firstProjectId, Duration.hours(1)),
        timeEntry(secondProjectId, Duration.hours(1)),
        timeEntry(thirdProjectId, Duration.hours(4)),
      ],
      euro
    );

    // Rounded alone, the shares are 16.67 + 16.67 + 66.67 = 100.01.
    expect(formatShares(allocation)).toStrictEqual([
      [firstProjectId, "16.67", true],
      [secondProjectId, "16.67", true],
      [thirdProjectId, "66.66", true],
    ]);
    expect(
      BigDecimal.format(
        BigDecimal.sumAll(allocation.shares.map((share) => share.amount))
      )
    ).toBe("100");
  });

  it("gives the extra unit of a tie to the same Project in any order of the time", () => {
    const time = [
      timeEntry(firstProjectId, Duration.hours(1)),
      timeEntry(secondProjectId, Duration.hours(1)),
      timeEntry(thirdProjectId, Duration.hours(1)),
    ];

    const shareOfFirst = (timeEntries: typeof time) =>
      formatShares(
        allocateSpend(
          { target: memberTarget, period, amount: amount("100") },
          timeEntries,
          euro
        )
      ).find(([projectId]) => projectId === firstProjectId);

    expect(shareOfFirst(time)).toStrictEqual([firstProjectId, "33.34", true]);
    expect(shareOfFirst(time.toReversed())).toStrictEqual([
      firstProjectId,
      "33.34",
      true,
    ]);
  });

  it("never gives a share less than nothing when the Spend is smaller than its Projects", () => {
    const projectIds = Array.from({ length: 10 }, () =>
      ProjectId.make(generateUuid())
    );

    const allocation = allocateSpend(
      { target: memberTarget, period, amount: amount("0.05") },
      projectIds.map((projectId) => timeEntry(projectId, Duration.hours(1))),
      euro
    );

    expect(
      allocation.shares.map((share) => BigDecimal.format(share.amount))
    ).toStrictEqual(["0.01", "0.01", "0.01", "0.01", "0.01"]);
  });

  it("leaves the Spend unassigned when the Workspace Member has no Project time in its period", () => {
    const allocation = allocateSpend(
      { target: memberTarget, period, amount: amount("40") },
      [
        timeEntry(firstProjectId, Duration.hours(1), period.end),
        {
          ...timeEntry(secondProjectId, Duration.hours(1)),
          workspaceMemberId: WorkspaceMemberId.make(generateUuid()),
        },
      ],
      euro
    );

    expect(allocation.shares).toStrictEqual([]);
    expect(BigDecimal.format(allocation.unassigned)).toBe("40");
  });
});
