import { findSpendShare, SpendTarget } from "@recount/domain/spend";
import type { ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { $fontSize, $fontWeight, $spacing } from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Array, Option } from "effect";

import { getViewableSpendsQuery } from "#atoms/spend.ts";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import { SpendDialogs } from "./spend-dialogs.tsx";
import { SpendsTable } from "./spends-table.tsx";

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
  const spends = useWorkspaceAtomSuspense(getViewableSpendsQuery);

  if (Option.isNone(spends)) {
    return null;
  }

  const projectSpends = spends.value.filter((allocation) =>
    Option.isSome(findSpendShare(allocation, projectId))
  );

  return (
    <SpendDialogs>
      {({ openNewSpend, openEditSpend, openDeleteSpend }) => (
        <section {...stylex.props(styles.section)}>
          <div {...stylex.props(styles.header)}>
            <h2 {...stylex.props(styles.title)}>Spend</h2>
            <Button
              variant="ghost"
              onClick={() => {
                openNewSpend(SpendTarget.cases.Project.make({ projectId }));
              }}
            >
              <Icons.Plus />
              Add spend
            </Button>
          </div>
          {Array.isReadonlyArrayNonEmpty(projectSpends) ? (
            <SpendsTable
              spends={projectSpends}
              projectId={projectId}
              onEditSpend={openEditSpend}
              onDeleteSpend={openDeleteSpend}
            />
          ) : (
            <AppEmptyState
              title="No spend yet"
              description="Spend for this project, and its share of people's spend, shows here."
            />
          )}
        </section>
      )}
    </SpendDialogs>
  );
}
