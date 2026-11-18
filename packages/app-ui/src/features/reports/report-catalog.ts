import type { Activity } from "@recount/domain/activity";
import {
  amountAtHourlyRate,
  effectiveHourlyRate,
} from "@recount/domain/billing";
import type { CurrencyCode, HourlyRateAmount } from "@recount/domain/billing";
import type { Client } from "@recount/domain/client";
import type { TimeEntry } from "@recount/domain/time-entry";
import type { WorkspaceMemberId } from "@recount/kernel";
import { BigDecimal, Duration, Option } from "effect";

import type { BillingView } from "#atoms/billing.ts";
import type { ProjectView } from "#atoms/projects.ts";

/** Time Entries that share who logged them, their Project, Activity and duration. */
export interface ClassifiableTime extends Pick<
  TimeEntry,
  "projectId" | "activityId"
> {
  /** Null when the viewer may not see who logged the time. */
  readonly workspaceMemberId: WorkspaceMemberId | null;
  readonly entryDuration: Duration.Duration;
  readonly entryCount: number;
}

interface ReportWorkspaceMember {
  readonly id: WorkspaceMemberId;
  readonly username: string;
}

export interface Classification {
  readonly workspaceMember: ReportWorkspaceMember | undefined;
  readonly project: ProjectView | undefined;
  readonly client: Client | undefined;
  readonly activity: Activity | undefined;
  readonly isBillable: boolean;
  readonly duration: Duration.Duration;
  /** Null when the time is not billable, no rate applies, or rates are hidden. */
  readonly hourlyRate: HourlyRateAmount | null;
  /** Each entry's amount rounded to the currency, times the entries. Zero when `hourlyRate` is null. */
  readonly billableAmount: BigDecimal.BigDecimal;
}

export interface ReportCatalog {
  /** None when the Workspace Member may not see rates and amounts. */
  readonly currency: Option.Option<CurrencyCode>;
  readonly seesWhoLogged: boolean;
  readonly classify: (time: ClassifiableTime) => Classification;
}

export function makeReportCatalog({
  billing,
  workspaceMembers,
  projects,
  clients,
  activities,
}: {
  readonly billing: Option.Option<BillingView>;
  /** None when the viewer may not see who logged time. */
  readonly workspaceMembers: Option.Option<
    ReadonlyArray<ReportWorkspaceMember>
  >;
  readonly projects: ReadonlyArray<ProjectView>;
  readonly clients: ReadonlyArray<Client>;
  readonly activities: ReadonlyArray<Activity>;
}): ReportCatalog {
  const workspaceMembersById = new Map(
    Option.getOrElse(workspaceMembers, () => []).map((workspaceMember) => [
      workspaceMember.id,
      workspaceMember,
    ])
  );

  const projectsById = new Map(
    projects.map((project) => [project.id, project])
  );

  const clientsById = new Map(clients.map((client) => [client.id, client]));

  const activitiesById = new Map(
    activities.map((activity) => [activity.id, activity])
  );

  return {
    currency: Option.map(billing, ({ settings }) => settings.currency),
    seesWhoLogged: Option.isSome(workspaceMembers),
    classify: ({
      workspaceMemberId,
      projectId,
      activityId,
      entryDuration,
      entryCount,
    }) => {
      const project =
        projectId === null ? undefined : projectsById.get(projectId);

      const client =
        project?.clientId == null
          ? undefined
          : clientsById.get(project.clientId);

      const rate = Option.match(billing, {
        onNone: () => null,
        onSome: ({ hourlyRates, settings }) => {
          const hourlyRate =
            project?.isBillable === true
              ? effectiveHourlyRate(hourlyRates, {
                  projectId,
                  clientId: project.clientId,
                })
              : null;

          if (hourlyRate === null) {
            return null;
          }

          return {
            hourlyRate,
            amount: BigDecimal.multiply(
              amountAtHourlyRate(entryDuration, hourlyRate, settings.currency),
              BigDecimal.fromBigInt(BigInt(entryCount))
            ),
          };
        },
      });

      return {
        workspaceMember:
          workspaceMemberId === null
            ? undefined
            : workspaceMembersById.get(workspaceMemberId),
        project,
        client,
        activity:
          activityId === null ? undefined : activitiesById.get(activityId),
        isBillable: project?.isBillable ?? false,
        duration: Duration.times(entryDuration, entryCount),
        hourlyRate: rate === null ? null : rate.hourlyRate,
        billableAmount: rate === null ? BigDecimal.fromBigInt(0n) : rate.amount,
      };
    },
  };
}
