import type { ActionSectionId } from "#action/action-sections.ts";
import { bindAction } from "#action/action.ts";
import type { Action } from "#action/action.ts";
import { createActivityAction } from "#features/activity/activity-actions.ts";
import { signOutSessionAction } from "#features/auth/sign-out-session-action.ts";
import { createClientAction } from "#features/client/client-actions.ts";
import { createProjectAction } from "#features/project/project-actions.ts";
import { createSpendAction } from "#features/spend/spend-actions.ts";
import { contactSupportAction } from "#features/support/contact-support-action.ts";
import { createWorkspaceAction } from "#features/workspace/workspace-actions.ts";

export const commandMenuCatalogue: Record<
  ActionSectionId,
  ReadonlyArray<Action<undefined>>
> = {
  navigation: [],
  workspace: [createWorkspaceAction],
  project: [createProjectAction],
  client: [createClientAction],
  activity: [createActivityAction],
  spend: [bindAction(createSpendAction, null)],
  help: [contactSupportAction],
  account: [signOutSessionAction],
};
