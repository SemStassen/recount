import type { WorkspacePage } from "#hooks/use-app-pages.ts";

export const goToWorkspacePageLabel = (page: WorkspacePage) =>
  `Go to ${page.label}`;
