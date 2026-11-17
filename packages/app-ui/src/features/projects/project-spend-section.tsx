import { projectShare, SpendTarget } from "@recount/domain/spend";
import type { ProjectId } from "@recount/kernel";
import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import {
  $color,
  $fontSize,
  $fontWeight,
  $spacing,
} from "@recount/ui/tokens.stylex";
import * as stylex from "@stylexjs/stylex";
import { Array, BigDecimal, Option } from "effect";

import { getViewableSpendsQuery } from "#atoms/budget.ts";
import { spendDialogHandle } from "#features/spend/spend-dialog.tsx";
import { SpendsTable } from "#features/spend/spends-table.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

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
  empty: {
    margin: 0,
    color: $color.mutedForeground,
    fontSize: $fontSize.sm,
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

  const projectSpends = spends.value.filter(
    ({ allocation }) => !BigDecimal.isZero(projectShare(allocation, projectId))
  );

  return (
    <section {...stylex.props(styles.section)}>
      <div {...stylex.props(styles.header)}>
        <h2 {...stylex.props(styles.title)}>Spend</h2>
        <Button
          variant="ghost"
          onClick={() => {
            spendDialogHandle.openWithPayload({
              kind: "create",
              target: SpendTarget.cases.Project.make({ projectId }),
            });
          }}
        >
          <Icons.Plus />
          Add spend
        </Button>
      </div>
      {Array.isReadonlyArrayNonEmpty(projectSpends) ? (
        <SpendsTable spends={projectSpends} projectId={projectId} />
      ) : (
        <p {...stylex.props(styles.empty)}>
          No spend counts toward this project yet.
        </p>
      )}
    </section>
  );
}
