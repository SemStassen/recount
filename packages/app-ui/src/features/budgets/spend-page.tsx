import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Array, Option } from "effect";

import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/workspace-atoms.ts";

import { getViewableProjectCostsQuery } from "./project-costs-state.ts";
import { spendDialogHandle } from "./spend-dialog.tsx";
import { SpendsTable } from "./spends-table.tsx";

export function SpendPage() {
  const costs = useWorkspaceAtomSuspense(getViewableProjectCostsQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppBreadcrumbs page="Spend" />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <Button
            onClick={() => {
              spendDialogHandle.openWithPayload({
                kind: "create",
                target: null,
              });
            }}
          >
            <Icons.Plus />
            Add spend
          </Button>
        </AppPageHeaderEnd>
      </AppPageHeader>
      <AppPageContent width="full">
        <div>
          {Option.match(costs, {
            onNone: () => null,
            onSome: (projectCosts) =>
              Array.isReadonlyArrayNonEmpty(projectCosts.spends) ? (
                <SpendsTable
                  costs={projectCosts}
                  spends={projectCosts.spends}
                />
              ) : (
                <AppEmptyState
                  title="No spend yet"
                  description="Add what tools and AI agents cost, such as a model invoice or a seat. It counts toward project budgets."
                />
              ),
          })}
        </div>
      </AppPageContent>
    </AppPage>
  );
}
