import { UpdateActivityCommand } from "@recount/domain/activity";
import { mayRunCommand } from "@recount/kernel";
import { Icons } from "@recount/ui/icons";

import { listActivitiesQuery } from "#atoms/activities.ts";
import { bindAction } from "#lib/action.ts";
import { defineRecordSource } from "#lib/command-menu.ts";
import type { CommandMenuContribution } from "#lib/command-menu.ts";

import { createActivity } from "./activity-actions.ts";

export const activityCommandMenu: CommandMenuContribution = {
  actions: [bindAction(createActivity, undefined)],
  records: defineRecordSource({
    group: "Activities",
    // The same rule as the Activities pages: whoever may edit them may open them.
    isAvailable: ({ self }) => mayRunCommand(self.role, UpdateActivityCommand),
    query: listActivitiesQuery,
    toRecord: (activity) => ({
      id: `activity:${activity.id}`,
      label: activity.name,
      icon: <Icons.Tag />,
      detail: activity.archivedAt === null ? undefined : "Archived",
      open: ({ navigate }) => {
        void navigate({
          to: "/$workspaceSlug/activities/$activityId",
          params: (params) => ({ ...params, activityId: activity.id }),
        });
      },
    }),
  }),
};
