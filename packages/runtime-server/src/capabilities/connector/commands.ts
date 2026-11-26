import { WorkspaceCommand, workspaceMembersWith } from "@recount/kernel";

import { ClientLink } from "./client/client-link.ts";
import { ProjectLink } from "./project/project-link.ts";

/** Links a Client to an external client. A later link for the same external client replaces it. */
export const LinkClientCommand = WorkspaceCommand(
  "connector/LinkClient",
  ClientLink.fields,
  {
    lane: "action",
    access: workspaceMembersWith("manageImports", "manageClients"),
    rejects: [],
  }
);

export type LinkClientCommand = typeof LinkClientCommand.Type;

export const LinkProjectCommand = WorkspaceCommand(
  "connector/LinkProject",
  ProjectLink.fields,
  {
    lane: "action",
    access: workspaceMembersWith("manageImports", "manageProjects"),
    rejects: [],
  }
);

export type LinkProjectCommand = typeof LinkProjectCommand.Type;
