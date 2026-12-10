import { Array, Option } from "effect";

import { ActionButton } from "#action/action-button.tsx";
import { listViewableSpendsQuery } from "#atoms/spend.ts";
import { useWorkspaceQuerySuspense } from "#atoms/use-workspace-query.ts";
import { AppBreadcrumbs } from "#components/app-breadcrumbs.tsx";
import { AppEmptyState } from "#components/app-empty-state.tsx";
import {
  AppPage,
  AppPageContent,
  AppPageHeader,
  AppPageHeaderEnd,
  AppPageHeaderStart,
} from "#components/app-page.tsx";

import { DetectedAgentSpendSection } from "./detected-agent-spend-section.tsx";
import { createSpendAction } from "./spend-actions.ts";
import { SpendsTable } from "./spends-table.tsx";

export function SpendPage() {
  const spends = useWorkspaceQuerySuspense(listViewableSpendsQuery);

  return (
    <AppPage>
      <AppPageHeader>
        <AppPageHeaderStart>
          <AppBreadcrumbs page="Spend" />
        </AppPageHeaderStart>
        <AppPageHeaderEnd>
          <ActionButton size="sm" action={createSpendAction} subject={null} />
        </AppPageHeaderEnd>
      </AppPageHeader>
      <AppPageContent width="full">
        <div>
          <DetectedAgentSpendSection />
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
