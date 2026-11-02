import { ClientId, ProjectId } from "@recount/kernel";
import { Schema, SchemaTransformation } from "effect";

import {
  HourlyRate,
  HourlyRateAmountFromString,
  HourlyRateTarget,
} from "./hourly-rate.ts";

/** A row stores its target as nullable columns: neither means the Workspace. */
export const HourlyRateRow = Schema.Struct({
  projectId: Schema.NullOr(ProjectId),
  clientId: Schema.NullOr(ClientId),
  amount: HourlyRateAmountFromString,
}).pipe(
  Schema.decodeTo(
    Schema.toType(HourlyRate),
    SchemaTransformation.transform({
      decode: ({ projectId, clientId, amount }) => ({
        target: hourlyRateTargetFromColumns({ projectId, clientId }),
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
  readonly clientId: ClientId | null;
} {
  return HourlyRateTarget.match(target, {
    Workspace: () => ({ projectId: null, clientId: null }),
    Client: ({ clientId }) => ({
      projectId: null,
      clientId,
    }),
    Project: ({ projectId }) => ({ projectId, clientId: null }),
  });
}

function hourlyRateTargetFromColumns({
  projectId,
  clientId,
}: {
  readonly projectId: ProjectId | null;
  readonly clientId: ClientId | null;
}): HourlyRateTarget {
  if (projectId !== null) {
    return HourlyRateTarget.cases.Project.make({ projectId });
  }

  if (clientId !== null) {
    return HourlyRateTarget.cases.Client.make({ clientId });
  }

  return HourlyRateTarget.cases.Workspace.make({});
}
