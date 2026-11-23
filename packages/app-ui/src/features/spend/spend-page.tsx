import { Array, Option } from "effect";

import { listViewableSpendsQuery } from "#atoms/spend.ts";
import { ActionButton } from "#components/action-button.tsx";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderStart,
} from "#components/app-page.tsx";
import { useWorkspaceAtomSuspense } from "#hooks/use-workspace-atom.ts";

import { addSpendAction } from "./spend-actions.ts";
import { SpendsTable } from "./spends-table.tsx";

export function SpendPage() {
  const spends = useWorkspaceAtomSuspense(listViewableSpendsQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppBreadcrumbs page="Spend" />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <ActionButton action={addSpendAction} subject={null} />
        </AppPageHeaderEnd>
      </AppPageHeader>
      <AppPageContent width="full">
        <div>
          {Option.match(spends, {
            onNone: () => null,
            onSome: (viewableSpends) =>
              Array.isReadonlyArrayNonEmpty(viewableSpends) ? (
                <SpendsTable spends={viewableSpends} />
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
