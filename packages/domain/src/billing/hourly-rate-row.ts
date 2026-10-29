import { ProjectId, WorkspaceMemberId } from "@recount/kernel";
import { Schema, SchemaTransformation } from "effect";

import {
  HourlyRate,
  HourlyRateAmountFromString,
  HourlyRateTarget,
} from "./hourly-rate.ts";

/** A row stores its target as nullable columns: neither means the Workspace. */
export const HourlyRateRow = Schema.Struct({
  projectId: Schema.NullOr(ProjectId),
  workspaceMemberId: Schema.NullOr(WorkspaceMemberId),
  amount: HourlyRateAmountFromString,
}).pipe(
  Schema.decodeTo(
    Schema.toType(HourlyRate),
    SchemaTransformation.transform({
      decode: ({ projectId, workspaceMemberId, amount }) => ({
        target: hourlyRateTargetFromColumns({ projectId, workspaceMemberId }),
        amount,
      }),
      encode: ({ target, amount }) => ({
        ...hourlyRateTargetColumns(target),
        amount,
      }),
    })
  )
);

export function hourlyRateTargetColumns(target: HourlyRateTarget): {
  readonly projectId: ProjectId | null;
  readonly workspaceMemberId: WorkspaceMemberId | null;
} {
  return HourlyRateTarget.match(target, {
    Workspace: () => ({ projectId: null, workspaceMemberId: null }),
    WorkspaceMember: ({ workspaceMemberId }) => ({
      projectId: null,
      workspaceMemberId,
    }),
    Project: ({ projectId }) => ({ projectId, workspaceMemberId: null }),
  });
}

function hourlyRateTargetFromColumns({
  projectId,
  workspaceMemberId,
}: {
  readonly projectId: ProjectId | null;
  readonly workspaceMemberId: WorkspaceMemberId | null;
}): HourlyRateTarget {
  if (projectId !== null) {
    return HourlyRateTarget.cases.Project.make({ projectId });
  }

  if (workspaceMemberId !== null) {
    return HourlyRateTarget.cases.WorkspaceMember.make({ workspaceMemberId });
  }

  return HourlyRateTarget.cases.Workspace.make({});
}
