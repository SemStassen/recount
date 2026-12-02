import { findSpendShare, SpendTarget } from "@recount/domain/spend";
import type { ProjectId } from "@recount/kernel";
import { $fontSize, $fontWeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Array, Option } from "effect";

import { ActionButton } from "#action/action-button.tsx";
import { listViewableSpendsQuery } from "#atoms/spend.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { createSpendAction } from "#features/spend/spend-actions.ts";
import { SpendsTable } from "#features/spend/spends-table.tsx";

const styles = stylex.create({
  section: {
    gap: $spacing[4],
    display: "flex",
    flexDirection: "column",
  },
  header: {
    alignItems: "center",
    display: "flex",
    justifyContent: "space-between",
    minHeight: $spacing[8],
  },
  title: {
    margin: 0,
    fontSize: $fontSize.md,
    fontWeight: $fontWeight.medium,
  },
});

interface ProjectSpendSectionProps {
  readonly projectId: ProjectId;
}

export function ProjectSpendSection({ projectId }: ProjectSpendSectionProps) {
  const spends = useWorkspaceQuerySuspense(listViewableSpendsQuery);

  if (Option.isNone(spends)) {
    return null;
  }

  const projectSpends = spends.value.filter((allocation) =>
    Option.isSome(findSpendShare(allocation, projectId))
  );

  return (
    <section {...stylex.props(styles.section)}>
      <div {...stylex.props(styles.header)}>
        <h2 {...stylex.props(styles.title)}>Spend</h2>
        <ActionButton
          action={createSpendAction}
          subject={SpendTarget.cases.Project.make({ projectId })}
          variant="ghost"
        />
      </div>
      {Array.isReadonlyArrayNonEmpty(projectSpends) ? (
        <SpendsTable spends={projectSpends} projectId={projectId} />
      ) : (
        <AppEmptyState
          title="No spend yet"
          description="Spend for this project, and its share of people's spend, shows here."
        />
      )}
    </section>
  );
}
