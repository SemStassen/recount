import { describe, expect, it } from "@effect/vitest";
import {
  generateUuid,
  ProjectId,
  SpendId,
  WorkspaceMemberId,
} from "@recount/kernel";
import { Array, BigDecimal, DateTime, Duration, Option, Schema } from "effect";

import { CurrencyCode } from "#billing";
import {
  allocateSpends,
  Spend,
  SpendAmountFromString,
  SpendTarget,
} from "#spend";

const euro = CurrencyCode.make("EUR");

const workspaceMemberId = WorkspaceMemberId.make(generateUuid());

const memberTarget = SpendTarget.cases.WorkspaceMember.make({
  workspaceMemberId,
});

const period = {
  start: DateTime.makeUnsafe("2026-11-01T00:00:00Z"),
  end: DateTime.makeUnsafe("2026-12-01T00:00:00Z"),
};

const spend = (target: SpendTarget, amount: string) =>
  Spend.make({
    id: SpendId.make(generateUuid()),
    target,
    period,
    amount: Schema.decodeSync(SpendAmountFromString)(amount),
    vendor: Spend.fields.vendor.make("Anthropic"),
  });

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

// In id order, because the shares are allocated in id order.
const firstProjectId = ProjectId.make("00000000-0000-7000-8000-000000000001");
const secondProjectId = ProjectId.make("00000000-0000-7000-8000-000000000002");
const thirdProjectId = ProjectId.make("00000000-0000-7000-8000-000000000003");

const allocateSpend = (
  oneSpend: Spend,
  timeEntries: Parameters<typeof allocateSpends>[1],
  currency: CurrencyCode
) =>
  Option.getOrThrow(
    Array.head(allocateSpends([oneSpend], timeEntries, currency))
  );

const formatShares = (allocation: ReturnType<typeof allocateSpend>) =>
  allocation.shares.map((share) => [
    share.projectId,
    BigDecimal.format(share.amount),
    share.isEstimate,
  ]);

describe(allocateSpends, () => {
  it("gives a Project's Spend to that Project, exactly", () => {
    const allocation = allocateSpend(
      spend(
        SpendTarget.cases.Project.make({ projectId: firstProjectId }),
        "120"
      ),
      [timeEntry(secondProjectId, Duration.hours(3))],
      euro
    );

    expect(formatShares(allocation)).toStrictEqual([
      [firstProjectId, "120", false],
    ]);
    expect(BigDecimal.isZero(allocation.unassigned)).toBe(true);
  });

  it("splits a Workspace Member's Spend by their Project time, rounded so the shares add up to it", () => {
    const allocation = allocateSpend(
      spend(memberTarget, "100"),
      [
        timeEntry(firstProjectId, Duration.hours(1)),
        timeEntry(secondProjectId, Duration.hours(1)),
        timeEntry(thirdProjectId, Duration.hours(4)),
      ],
      euro
    );

    // Rounded alone, the shares are 16.67 + 16.67 + 66.67 = 100.01.
    expect(formatShares(allocation)).toStrictEqual([
      [firstProjectId, "16.66", true],
      [secondProjectId, "16.67", true],
      [thirdProjectId, "66.67", true],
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
        allocateSpend(spend(memberTarget, "100"), timeEntries, euro)
      ).find(([projectId]) => projectId === thirdProjectId);

    expect(shareOfThird(time)).toStrictEqual([thirdProjectId, "33.34", true]);
    expect(shareOfThird(time.toReversed())).toStrictEqual([
      thirdProjectId,
      "33.34",
      true,
    ]);
  });

  it("leaves out Projects whose share rounds to nothing", () => {
    const projectIds = Array.makeBy(10, () => ProjectId.make(generateUuid()));

    const allocation = allocateSpend(
      spend(memberTarget, "0.05"),
      projectIds.map((projectId) => timeEntry(projectId, Duration.hours(1))),
      euro
    );

    expect(
      allocation.shares.map((share) => BigDecimal.format(share.amount))
    ).toStrictEqual(["0.01", "0.01", "0.01", "0.01", "0.01"]);
  });

  it("gives nothing to a Project with only zero-length time", () => {
    const allocation = allocateSpend(
      spend(memberTarget, "100.50"),
      [
        timeEntry(firstProjectId, Duration.hours(1)),
        timeEntry(thirdProjectId, Duration.zero),
      ],
      CurrencyCode.make("JPY")
    );

    expect(formatShares(allocation)).toStrictEqual([
      [firstProjectId, "100.5", true],
    ]);
  });

  it("leaves the Spend unassigned when the Workspace Member has no Project time in its period", () => {
    const allocation = allocateSpend(
      spend(memberTarget, "40"),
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
