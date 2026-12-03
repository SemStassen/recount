export const actionSections = [
  { id: "navigation", label: "Navigation" },
  { id: "workspace", label: "Workspace" },
  { id: "project", label: "Project" },
  { id: "client", label: "Client" },
  { id: "activity", label: "Activity" },
  { id: "spend", label: "Spend" },
  { id: "help", label: "Help" },
  { id: "account", label: "Account" },
] as const satisfies ReadonlyArray<{
  readonly id: Lowercase<string>;
  readonly label: string;
}>;

export type ActionSectionId = (typeof actionSections)[number]["id"];
