import { Button } from "@recount/ui/button";
import { Icons } from "@recount/ui/icons";
import { Array, Option } from "effect";

import { getViewableSpendsQuery } from "#atoms/spend.ts";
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

import { SpendDialogs } from "./spend-dialogs.tsx";
import { SpendsTable } from "./spends-table.tsx";

export function SpendPage() {
  const spends = useWorkspaceAtomSuspense(getViewableSpendsQuery);

  return (
    <SpendDialogs>
      {({ openNewSpend, openEditSpend, openDeleteSpend }) => (
        <AppPage>
          <AppPageHeader>
            <AppPageHeaderStart>
              <AppBreadcrumbs page="Spend" />
            </AppPageHeaderStart>
            <AppPageHeaderEnd>
              <Button
                onClick={() => {
                  openNewSpend(null);
                }}
              >
                <Icons.Plus />
                Add spend
              </Button>
            </AppPageHeaderEnd>
          </AppPageHeader>
          <AppPageContent width="full">
            <div>
              {Option.match(spends, {
                onNone: () => null,
                onSome: (viewableSpends) =>
                  Array.isReadonlyArrayNonEmpty(viewableSpends) ? (
                    <SpendsTable
                      spends={viewableSpends}
                      onEditSpend={openEditSpend}
                      onDeleteSpend={openDeleteSpend}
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
      )}
    </SpendDialogs>
  );
}
