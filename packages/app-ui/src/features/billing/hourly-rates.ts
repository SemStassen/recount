import { HourlyRateTarget } from "@recount/domain/billing";
import type { HourlyRate, HourlyRateAmount } from "@recount/domain/billing";
import { BigDecimal } from "effect";

/** The rate set on this target itself, not one it inherits. */
export function ownHourlyRate(
  hourlyRates: ReadonlyArray<HourlyRate>,
  target: HourlyRateTarget
): HourlyRateAmount | null {
  return (
    hourlyRates.find((hourlyRate) =>
      HourlyRateTarget.match(target, {
        Workspace: () => HourlyRateTarget.guards.Workspace(hourlyRate.target),
        WorkspaceMember: ({ workspaceMemberId }) =>
          HourlyRateTarget.guards.WorkspaceMember(hourlyRate.target) &&
          hourlyRate.target.workspaceMemberId === workspaceMemberId,
        Project: ({ projectId }) =>
          HourlyRateTarget.guards.Project(hourlyRate.target) &&
          hourlyRate.target.projectId === projectId,
      })
    )?.amount ?? null
  );
}

export function isSameHourlyRate(
  a: HourlyRateAmount | null,
  b: HourlyRateAmount | null
) {
  return a === null || b === null ? a === b : BigDecimal.equals(a, b);
}
