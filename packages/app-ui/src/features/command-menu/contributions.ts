import { activityCommandMenu } from "#features/activities/activity-command-menu.tsx";
import { clientCommandMenu } from "#features/clients/client-command-menu.tsx";
import { projectCommandMenu } from "#features/projects/project-command-menu.tsx";
import { spendCommandMenu } from "#features/spend/spend-command-menu.ts";
import type { CommandMenuContribution } from "#lib/command-menu.ts";

/** One line for each area. The area's own file says what it adds. */
export const commandMenuContributions: ReadonlyArray<CommandMenuContribution> =
  [
    projectCommandMenu,
    clientCommandMenu,
    activityCommandMenu,
    spendCommandMenu,
  ];
