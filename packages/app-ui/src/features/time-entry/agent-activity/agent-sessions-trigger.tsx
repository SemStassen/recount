import type { TimeEntry } from "@recount/domain/time-entry";
import { hasPermission } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { $fontSize } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import type { DateTime } from "effect";
import { useState } from "react";

import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { getSelfWorkspaceMemberQuery } from "#atoms/workspace-member.ts";
import { useAgentActivityRange } from "#hooks/use-agent-activity.ts";
import {
  AgentRepoMappingTarget,
  unionActiveDuration,
} from "#host/agent-activity.ts";
import type { AgentActivity } from "#host/agent-activity.ts";
import { useAppHost } from "#host/app-host.tsx";
import {
  formatEstimateLabel,
  sumEstimatedUsd,
} from "#lib/agent-activity-format.ts";
import { formatDuration } from "#lib/date-time-format.ts";
import { zonedDayRange } from "#lib/date-time.ts";

import { AgentSessionsDialog } from "./agent-sessions-dialog.tsx";

const styles = stylex.create({
  pill: {
    fontSize: $fontSize.xs,
    fontVariantNumeric: "tabular-nums",
  },
});

interface SupportedAgentSessionsTriggerProps {
  readonly operations: AgentActivity;
  readonly day: DateTime.Zoned;
  readonly timeEntries: ReadonlyArray<TimeEntry>;
}

function SupportedAgentSessionsTrigger({
  operations,
  day,
  timeEntries,
}: SupportedAgentSessionsTriggerProps) {
  const [isOpen, setIsOpen] = useState(false);
  const { role } = useWorkspaceQuerySuspense(getSelfWorkspaceMemberQuery);

  const { summary } = useAgentActivityRange(operations, {
    range: zonedDayRange(day),
    activeSpendIds: null,
  });

  if (summary === null || !summary.enabled || summary.sessions.length === 0) {
    return null;
  }

  const ignoredRepoKeys = new Set(
    summary.mappings
      .filter(({ target }) =>
        AgentRepoMappingTarget.isAnyOf(["Ignored"])(target)
      )
      .map(({ repoKey }) => repoKey)
  );

  const includedSessions = summary.sessions.filter(
    ({ repoKey }) => !ignoredRepoKeys.has(repoKey)
  );

  const canSeeMoney =
    hasPermission(role, "billing:read") && hasPermission(role, "spend:read");

  const activeDuration = unionActiveDuration(
    includedSessions.flatMap(({ activeIntervals }) => activeIntervals)
  );

  const totalCost = sumEstimatedUsd(includedSessions);

  const labelParts =
    includedSessions.length === 0
      ? ["Agents", "ignored"]
      : [
          "Agents",
          formatDuration(activeDuration),
          ...(canSeeMoney && totalCost.estimatedListPriceUsd !== null
            ? [formatEstimateLabel(totalCost, { isCompact: true })]
            : []),
        ];

  return (
    <>
      <Button
        variant="ghost"
        size="sm"
        xstyle={styles.pill}
        onClick={() => {
          setIsOpen(true);
        }}
      >
        {labelParts.join(" · ")}
      </Button>
      {isOpen && (
        <AgentSessionsDialog
          isOpen={isOpen}
          onOpenChange={setIsOpen}
          day={day}
          operations={operations}
          fallbackSummary={summary}
          timeEntries={timeEntries}
        />
      )}
    </>
  );
}

interface AgentSessionsTriggerProps {
  readonly day: DateTime.Zoned;
  readonly timeEntries: ReadonlyArray<TimeEntry>;
}

export function AgentSessionsTrigger({
  day,
  timeEntries,
}: AgentSessionsTriggerProps) {
  const { agentActivity } = useAppHost();

  if (agentActivity.kind === "unsupported") {
    return null;
  }

  return (
    <SupportedAgentSessionsTrigger
      operations={agentActivity.operations}
      day={day}
      timeEntries={timeEntries}
    />
  );
}
