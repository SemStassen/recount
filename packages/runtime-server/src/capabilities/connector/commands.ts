import { ClientLink, ProjectLink } from "@recount/domain/connector";
import { workspaceMembersWith, WorkspaceCommand } from "@recount/kernel";

/** Links a Client to an external client. A later link for the same external client replaces it. */
export const LinkClientCommand = WorkspaceCommand(
  "connector/LinkClient",
  ClientLink.fields,
  {
    access: workspaceMembersWith("manageImports", "manageClients"),
    rejects: [],
  }
);

export type LinkClientCommand = typeof LinkClientCommand.Type;

export const LinkProjectCommand = WorkspaceCommand(
  "connector/LinkProject",
  ProjectLink.fields,
  {
    access: workspaceMembersWith("manageImports", "manageProjects"),
    rejects: [],
  }
);

export type LinkProjectCommand = typeof LinkProjectCommand.Type;
